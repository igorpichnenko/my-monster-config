import puppeteer from "puppeteer";
const b = await puppeteer.launch({ headless: "new", args: ["--no-sandbox", "--disable-dev-shm-usage"] });
const p = await b.newPage();
await p.goto("data:text/html,<h1>ok</h1>");
console.log("title:", await p.title() || "(none)", "| render OK");
await b.close();
