// Natalie Arai
// Assignment: Stock Ticker App part 2
// app.js - multiview Node.js web app where view 1 "/" is the search form (home.html) and view 2 "/proess" reads the form data, 
//          searches mongodb, and shows the results

var http = require('http');
var url = require('url');
var fs = require('fs');
var {MongoClient} = require('mongodb');

// connection string 
var uri = process.env.MONGODB_URI || "mongodb+srv://nataliearai_db_user:mongo-pwd@cluster0.aewjps5.mongodb.net/";
var client = new MongoClient(uri);
var collection = client.db("Stock").collection("PublicCompanies");

// using an API key from Finnhub 
var apiKey = process.env.FINHUBB_API_KEY;

// use the port 8080 locally
var port = process.env.PORT || 8080;

// shared top of the results page
var pageTop = "<!DOCTYPE html><html><head><meta charset='utf-8'>" +
    "<meta name = 'viewport' content='width=device-width, initial-scale=1'>" +
    "<title>Search Results</title><style>" +
    "body {font-family: Georgia, serif; color: #1F2A24; margin: 40px auto; padding: 0 20px;}" +
    "h1 {font-size: 32px; border-bottom: 3px double #1F2A24; padding-bottom: 8px;}" +
    "table {width: 100%; border-collapse: collapse; font-size: 18px;}" +
    "th, td {text-align: left; padding: 10px 6px; border: 1px solid #B8B2A4;}" +
    "th {background-color: #1F2A24; color: #F4F1EA;}" +
    "a {color: #2E6B4F;}" + 
    ".note {font-size: 14px; font-style: italic;}</style></head><body>";

// get the current price of a stock from Finnhub API using fetch
async function getLivePrice(ticker) {
    // check if an api key exists
    if (!apiKey)
        return null; // no key set, so use the price from the file
    try {
        // make the api request
        var response = await fetch("https://finnhub.io/api/v1/quote?symbol=" + ticker + "&token=" + apiKey);
        var data = await response.json(); // convert the response into a javascript object
        // check if the price is valid
        if (data.c && data.c > 0)
            return data.c;
        return null; // since finnhub returns 0 for tickers it does not cover
    }
    catch (err) {
        console.log("API error for " + ticker + ": " + err);
        return null;
    }
}

// view 2: searches the database and display the matches
async function processSearch(query, res) {
    var search = (query.search || "").trim();
    var type = query.type;
    try {
        // decide whether we are searching by company name or by ticker symbol
        var filter;
        if (type == "ticker") 
            filter = { ticker: search.toUpperCase() }; // since tickers are stored in capitals 
        else 
            filter = { company: new RegExp("^" + search + "$", "i") }; // checks for exact name with any capitalization
        // wait for the find to finish before using the results
        var matches = await collection.find(filter, { projection: { _id: 0} }).toArray();
        // get the current price for each match from the API
        for (var k = 0; k < matches.length; k++) {
            var live = await getLivePrice(matches[k].ticker);
            matches[k].fromApi = (live != null);
            if (live != null)
                matches[k].price = live;
        }
        // display the results in the console
        console.log("Search by " + type + ": " + search);
        if (matches.length == 0) 
            console.log(" no matches");
        for (var i = 0; i < matches.length; i++)
            console.log(" " + matches[i].company + ", " + matches[i].ticker + ", $" + matches[i].price.toFixed(2) + (matches[i].fromApi ? " (current price from API)" : " (price from file)"));
        // display the results in the web page
        res.writeHead(200, {'Content-Type': 'text/html'});
        // write the beginning of the html page
        res.write(pageTop);
        res.write("<h1>Results</h1>");
        // displaying the user's search
        res.write("<p>Searching by " + (type == "ticker" ? "ticker symbol" : "company name") + ": <strong>" + search + "</strong></p>");
        if (matches.length == 0) { // for an empty results array
            res.write("<p>No companies matched your search.</p>");
        }
        else { // building the results table
            res.write("<table><tr><th>Company</th><th>Ticker</th><th>Price</th></tr>");
            for (var j = 0; j < matches.length; j++) {
                res.write("<tr><td>" + matches[j].company + "</td><td>" + matches[j].ticker + "</td><td>$" + matches[j].price.toFixed(2) + (matches[j].fromApi ? "" : " *") + "</td></tr>");
            }
            res.write("</table>");
            // credit the API and explain if a price comes from the file instead
            var anyFromFile = matches.some(function(m) {return !m.fromApi; });
            res.write("<p class='note'>Current prices from the Finnhub API." + (anyFromFile ? " * Current price not available so the price from the file is shown" : "") + "</p>");
        }
        res.write("<p><a href='/'>New search</a></p>");
        res.end("</body></html>");
    }
    catch (err) {
        console.log("Database error: " + err);
        res.writeHead(500, {'Content-Type': 'text/html'});
        res.end(pageTop + "<h1>Error</h1><p>Sorry, the search could not be completed.</p><p><a href='/'>Back</a></p></body></html>");
    }
}

// the serve chooses a view based on the path in the url
http.createServer(function (req, res) {
    // parse the requested url
    var parsed = url.parse(req.url, true);
    if (parsed.pathname == "/") {
        // view 1 sends the form from home.html
        fs.readFile("home.html", function (err, txt) { // reads the file
            // if the file cannot be read
            if (err) {
                res.writeHead(500, {'Content-Type': 'text/html'});
                res.end("Could not load the home page");
                return;
            }
            // if the file is successfully read
            res.writeHead(200, {'Content-Type': 'text/html'});
            res.write(txt);
            res.end();
        });
    }
    // the resutls page
    else if (parsed.pathname == "/process") {
        processSearch(parsed.query, res);
    }
    // handling unknown pages
    else {
        res.writeHead(404, {'Content-Type': 'text/html'});
        res.end("Unknown page request");
    }
}).listen(port); // starting the server

console.log("Server running on port " + port);