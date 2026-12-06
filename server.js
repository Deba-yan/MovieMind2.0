const express = require("express");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");

const PORT = process.env.PORT || 3000;
const DB_FILE = path.join(__dirname, "data", "db.json");
const SECRET_FILE = path.join(__dirname, "data", ".secret");

const DEMO_EMAIL = process.env.DEMO_EMAIL || "demo@moviemind.in";
const DEMO_PASSWORD = process.env.DEMO_PASSWORD || "Demo@Movie2026";
const ytUrl = (vid) => `https://www.youtube.com/watch?v=${vid}`;

// ---------- tiny JSON-file database ----------
function loadDB() {
  try {
    return JSON.parse(fs.readFileSync(DB_FILE, "utf8"));
  } catch {
    return { users: [], leads: [] };
  }
}
function saveDB(db) {
  fs.mkdirSync(path.dirname(DB_FILE), { recursive: true });
  const tmp = DB_FILE + ".tmp";
  fs.writeFileSync(tmp, JSON.stringify(db, null, 2));
  fs.renameSync(tmp, DB_FILE);
}

// JWT secret: env var, else generated once and persisted
function getSecret() {
  if (process.env.JWT_SECRET) return process.env.JWT_SECRET;
  try {
    return fs.readFileSync(SECRET_FILE, "utf8").trim();
  } catch {
    const s = crypto.randomBytes(32).toString("hex");
    fs.mkdirSync(path.dirname(SECRET_FILE), { recursive: true });
    fs.writeFileSync(SECRET_FILE, s, { mode: 0o600 });
    return s;
  }
}
const SECRET = getSecret();

function hashPbkdf2(password) {
  const salt = crypto.randomBytes(16).toString("hex");
  const dk = crypto.pbkdf2Sync(password, Buffer.from(salt, "hex"), 120000, 32, "sha256").toString("hex");
  return `pbkdf2$${salt}$${dk}`;
}

async function verifyPassword(password, stored) {
  if (!stored) return false;
  if (stored.startsWith("pbkdf2$")) {
    const parts = stored.split("$");
    if (parts.length !== 3) return false;
    const [, saltHex, hashHex] = parts;
    const dk = crypto.pbkdf2Sync(password, Buffer.from(saltHex, "hex"), 120000, 32, "sha256");
    const expected = Buffer.from(hashHex, "hex");
    return dk.length === expected.length && crypto.timingSafeEqual(dk, expected);
  }
  return bcrypt.compare(password, stored);
}

// ---------- catalogue data ----------
const TRENDING = [
  { id: "1", rank: 1, title: "Stranger Things", image: "assets/img1.webp", genre: "Sci-Fi Horror", year: 2025, trailerId: "PssKpzB0Ah0", trailerUrl: ytUrl("PssKpzB0Ah0"), description: "The final chapter in Hawkins brings the battle against Vecna and the Upside Down to an epic climax." },
  { id: "2", rank: 2, title: "Raat Akeli Hai: The Bansal Murders", image: "assets/img10.webp", genre: "Crime Thriller", year: 2025, trailerId: "JRno64l5m6I", trailerUrl: ytUrl("JRno64l5m6I"), description: "Inspector Jatil Yadav returns to untangle a chilling conspiracy inside the wealthy Bansal household." },
  { id: "3", rank: 3, title: "The Great Indian Kapil Show", image: "assets/img2.webp", genre: "Comedy", year: 2025, trailerId: "bftjfqS3v6k", trailerUrl: ytUrl("bftjfqS3v6k"), description: "Kapil Sharma and his iconic comedy troupe bring star-studded interviews, sketches, and nonstop laughter." },
  { id: "4", rank: 4, title: "Jolly LL.B 3", image: "assets/img3.webp", genre: "Courtroom Comedy", year: 2025, trailerId: "eSgJ8PfSUSk", trailerUrl: ytUrl("eSgJ8PfSUSk"), description: "Two rival Jollys collide in Judge Tripathi's courtroom in a high-stakes legal showdown." },
  { id: "5", rank: 5, title: "The Girlfriend", image: "assets/img4.webp", genre: "Romance Drama", year: 2025, trailerId: "TYiE5GwZUdE", trailerUrl: ytUrl("TYiE5GwZUdE"), description: "A deeply emotional portrait of modern love, boundaries, and self-discovery." },
  { id: "6", rank: 6, title: "Single Papa", image: "assets/img5.webp", genre: "Family Comedy", year: 2025, trailerId: "WYhyxUbOLK8", trailerUrl: ytUrl("WYhyxUbOLK8"), description: "A chaotic, heartwarming comedy about stepping up into unexpected single parenthood." },
  { id: "7", rank: 7, title: "Andhra King Taluka", image: "assets/img6.webp", genre: "Drama", year: 2025, trailerId: "oeY828c-AXo", trailerUrl: ytUrl("oeY828c-AXo"), description: "An intense tale of fandom, ambition, and loyalty set against the vibrant world of Telugu cinema." },
  { id: "8", rank: 8, title: "Haq", image: "assets/img7.webp", genre: "Courtroom Drama", year: 2025, trailerId: "-x-e2evh3-c", trailerUrl: ytUrl("-x-e2evh3-c"), description: "A gripping fight for justice, truth, and constitutional rights inside the courtroom." },
  { id: "9", rank: 9, title: "The Great Flood", image: "assets/img8.webp", genre: "Disaster Sci-Fi", year: 2025, trailerId: "SYF0MxHVAR0", trailerUrl: ytUrl("SYF0MxHVAR0"), description: "On the last day of Earth as a catastrophic flood engulfs a high-rise, survival demands impossible choices." },
  { id: "10", rank: 10, title: "Saiyaara", image: "assets/img9.webp", genre: "Romance", year: 2025, trailerId: "9r-tT5IN0vg", trailerUrl: ytUrl("9r-tT5IN0vg"), description: "An intense musical romance following two passionate souls bound by melody and destiny." },
];

const LATEST_MOVIES = [
  { id: "latest-1", title: "Avengers: Doomsday", image: "assets/latest1.jpg", genre: "Action Sci-Fi", year: 2026, releaseTag: "2026 Blockbuster", trailerId: "irVNGjRFZGk", trailerUrl: ytUrl("irVNGjRFZGk"), tags: ["avengers", "marvel", "mcu", "superhero", "spider-man"], description: "Earth's Mightiest Heroes reunite across the multiverse to confront Doctor Doom." },
  { id: "latest-2", title: "Spider-Man: Brand New Day", image: "assets/latest2.jpg", genre: "Action Adventure", year: 2026, releaseTag: "2026 Hit", trailerId: "62bIsvRcPv0", trailerUrl: ytUrl("62bIsvRcPv0"), tags: ["spider-man", "marvel", "mcu", "superhero", "peter parker", "tom holland", "sony"], description: "Peter Parker begins a solitary new chapter in New York as dangerous threats emerge." },
  { id: "latest-3", title: "The Odyssey", image: "assets/latest3.jpg", genre: "Epic Action Drama", year: 2026, releaseTag: "2026 Release", trailerId: "Mzw2ttJD2qQ", trailerUrl: ytUrl("Mzw2ttJD2qQ"), tags: ["nolan", "christopher nolan", "epic", "mythology"], description: "Christopher Nolan's mythic adaptation of Homer's epic voyage across perilous seas." },
  { id: "latest-4", title: "Dune: Part Three", image: "assets/latest4.jpg", genre: "Sci-Fi Epic", year: 2026, releaseTag: "New 2026", trailerId: "NdvqHc56lE0", trailerUrl: ytUrl("NdvqHc56lE0"), description: "Paul Atreides faces the monumental consequences of his galactic empire in the trilogy finale." },
  { id: "latest-5", title: "Project Hail Mary", image: "assets/latest5.jpg", genre: "Sci-Fi Adventure", year: 2026, releaseTag: "2026 Release", trailerId: "m08TxIsFTRI", trailerUrl: ytUrl("m08TxIsFTRI"), description: "An astronaut awakens light-years from Earth on a lone mission to save humanity." },
  { id: "latest-6", title: "Toy Story 5", image: "assets/latest6.jpg", genre: "Animation Family", year: 2026, releaseTag: "2026 Family", trailerId: "c51ND9Hdbw0", trailerUrl: ytUrl("c51ND9Hdbw0"), description: "Woody, Buzz, and the gang face a brand-new world where toys compete with modern tech." },
  { id: "latest-7", title: "Supergirl", image: "assets/latest7.jpg", genre: "Superhero Action", year: 2026, releaseTag: "2026 Release", trailerId: "s1-pfiVMKAs", trailerUrl: ytUrl("s1-pfiVMKAs"), description: "Kara Zor-El embarks on a gritty cosmic quest across the universe." },
  { id: "latest-8", title: "The Mandalorian and Grogu", image: "assets/latest8.jpg", genre: "Sci-Fi Adventure", year: 2026, releaseTag: "2026 Release", trailerId: "_pa1KLXuW0Y", trailerUrl: ytUrl("_pa1KLXuW0Y"), description: "Din Djarin and Grogu leap onto the big screen for a high-stakes galactic mission." },
  { id: "latest-9", title: "Dhurandhar 2: The Revenge", image: "assets/latest9.jpg", genre: "Action Thriller", year: 2026, releaseTag: "2026 Action", trailerId: "Pb2KJlBGids", trailerUrl: ytUrl("Pb2KJlBGids"), description: "High-octane covert action returns as the mission escalates across borders." },
  { id: "latest-10", title: "Toxic", image: "assets/latest10.jpg", genre: "Action Crime", year: 2026, releaseTag: "2026 Pan-India", trailerId: "f5M1d7r2UNQ", trailerUrl: ytUrl("f5M1d7r2UNQ"), description: "A stylized underworld fairy tale set against a ruthless coastal syndicate." },
];

const CLASSIC_MOVIES = [
  { id: "classic-1", title: "The Amazing Spider-Man", image: "assets/classic1.jpg", genre: "Superhero Action", year: 2012, releaseTag: "Classic 2012", trailerId: "-tnxzJ0SSOw", trailerUrl: ytUrl("-tnxzJ0SSOw"), tags: ["spider-man", "amazing spider-man", "marvel", "superhero", "peter parker", "andrew garfield", "sony"], description: "Peter Parker uncovers a clue to his parents' disappearance and faces the Lizard as Spider-Man." },
  { id: "classic-2", title: "The Amazing Spider-Man 2", image: "assets/classic2.jpg", genre: "Superhero Action", year: 2014, releaseTag: "Classic 2014", trailerId: "nbp3Ra3Yp74", trailerUrl: ytUrl("nbp3Ra3Yp74"), tags: ["spider-man", "amazing spider-man", "marvel", "superhero", "peter parker", "andrew garfield", "electro", "sony"], description: "Spider-Man confronts Electro, Harry Osborn, and a formidable Oscorp conspiracy." },
  { id: "classic-3", title: "Spider-Man", image: "assets/classic3.jpg", genre: "Superhero Action", year: 2002, releaseTag: "Classic 2002", trailerId: "t06RUxPbp_c", trailerUrl: ytUrl("t06RUxPbp_c"), tags: ["spider-man", "marvel", "superhero", "peter parker", "tobey maguire", "green goblin", "sony"], description: "Bitten by a genetically altered spider, Peter Parker becomes New York's wall-crawling hero." },
  { id: "classic-4", title: "Spider-Man 2", image: "assets/classic4.jpg", genre: "Superhero Action", year: 2004, releaseTag: "Classic 2004", trailerId: "1s9Yln0YwCw", trailerUrl: ytUrl("1s9Yln0YwCw"), tags: ["spider-man", "marvel", "superhero", "peter parker", "tobey maguire", "doc ock", "sony"], description: "Peter Parker struggles to balance his double life while battling the brilliant Doctor Octopus." },
  { id: "classic-5", title: "Spider-Man 3", image: "assets/classic5.jpg", genre: "Superhero Action", year: 2007, releaseTag: "Classic 2007", trailerId: "e5wUilOeOmg", trailerUrl: ytUrl("e5wUilOeOmg"), tags: ["spider-man", "marvel", "superhero", "peter parker", "tobey maguire", "venom", "sandman", "sony"], description: "A mysterious black symbiote amplifies Spider-Man's powers as Sandman and Venom rise." },
  { id: "classic-6", title: "Spider-Man: Homecoming", image: "assets/classic6.jpg", genre: "Superhero Adventure", year: 2017, releaseTag: "2017 Hit", trailerId: "rk-dF1lIbIg", trailerUrl: ytUrl("rk-dF1lIbIg"), tags: ["spider-man", "marvel", "mcu", "superhero", "peter parker", "tom holland", "iron man", "avengers"], description: "Young Peter Parker tries to prove his worth as an Avenger while confronting the Vulture." },
  { id: "classic-7", title: "Spider-Man: Far From Home", image: "assets/classic7.jpg", genre: "Superhero Adventure", year: 2019, releaseTag: "2019 Hit", trailerId: "Nt9L1jCKGnE", trailerUrl: ytUrl("Nt9L1jCKGnE"), tags: ["spider-man", "marvel", "mcu", "superhero", "peter parker", "tom holland", "mysterio", "avengers"], description: "On a European school trip, Peter Parker teams up with Nick Fury against Mysterio." },
  { id: "classic-8", title: "Spider-Man: No Way Home", image: "assets/classic8.jpg", genre: "Superhero Action", year: 2021, releaseTag: "2021 Blockbuster", trailerId: "JfVOs4VSpmA", trailerUrl: ytUrl("JfVOs4VSpmA"), tags: ["spider-man", "marvel", "mcu", "multiverse", "superhero", "tom holland", "andrew garfield", "tobey maguire"], description: "When a spell fractures the multiverse, foes and Spider-Men from other worlds collide." },
  { id: "classic-9", title: "Spider-Man: Into the Spider-Verse", image: "assets/classic9.jpg", genre: "Animation Superhero", year: 2018, releaseTag: "Oscar Winner", trailerId: "g4Hbz2jLxvQ", trailerUrl: ytUrl("g4Hbz2jLxvQ"), tags: ["spider-man", "spider-verse", "miles morales", "marvel", "animation", "superhero", "sony"], description: "Teen Miles Morales becomes the Spider-Man of his universe and meets Spider-heroes across dimensions." },
  { id: "classic-10", title: "Spider-Man: Across the Spider-Verse", image: "assets/classic10.jpg", genre: "Animation Superhero", year: 2023, releaseTag: "2023 Hit", trailerId: "cqGjhVJWtEg", trailerUrl: ytUrl("cqGjhVJWtEg"), tags: ["spider-man", "spider-verse", "miles morales", "marvel", "animation", "multiverse", "superhero"], description: "Miles Morales catapults across the Multiverse into a society of Spider-People." },
  { id: "classic-11", title: "Venom", image: "assets/classic11.jpg", genre: "Sci-Fi Action", year: 2018, releaseTag: "2018 Hit", trailerId: "u9Mv98Gr5pY", trailerUrl: ytUrl("u9Mv98Gr5pY"), tags: ["venom", "spider-man", "marvel", "sony", "symbiote", "superhero", "tom hardy"], description: "Journalist Eddie Brock bonds with an alien symbiote that grants lethal superpowers." },
  { id: "classic-12", title: "Avengers: Endgame", image: "assets/classic12.jpg", genre: "Action Sci-Fi", year: 2019, releaseTag: "Classic Hit", trailerId: "TcMBFSGVi1c", trailerUrl: ytUrl("TcMBFSGVi1c"), tags: ["avengers", "marvel", "mcu", "superhero", "iron man", "spider-man", "thanos"], description: "The surviving Avengers assemble one final time to reverse Thanos's devastation." },
  { id: "classic-13", title: "Avengers: Infinity War", image: "assets/classic13.jpg", genre: "Action Sci-Fi", year: 2018, releaseTag: "2018 Blockbuster", trailerId: "6ZfuNTqbHE8", trailerUrl: ytUrl("6ZfuNTqbHE8"), tags: ["avengers", "marvel", "mcu", "superhero", "iron man", "spider-man", "thanos"], description: "Earth's Mightiest Heroes and the Guardians unite to stop Thanos from collecting the Infinity Stones." },
  { id: "classic-14", title: "Iron Man", image: "assets/classic14.jpg", genre: "Superhero Action", year: 2008, releaseTag: "Classic 2008", trailerId: "8ugaeA-nMTc", trailerUrl: ytUrl("8ugaeA-nMTc"), tags: ["iron man", "marvel", "mcu", "avengers", "superhero", "tony stark"], description: "Billionaire inventor Tony Stark builds a high-tech armored suit and launches the MCU." },
  { id: "classic-15", title: "The Dark Knight", image: "assets/classic15.jpg", genre: "Action Crime", year: 2008, releaseTag: "Classic 2008", trailerId: "EXeTwQWrcwY", trailerUrl: ytUrl("EXeTwQWrcwY"), tags: ["batman", "dc", "superhero", "joker", "nolan", "christopher nolan", "classic"], description: "Batman faces his greatest psychological and moral test when the Joker wreaks havoc on Gotham." },
  { id: "classic-16", title: "Inception", image: "assets/classic16.jpg", genre: "Sci-Fi Thriller", year: 2010, releaseTag: "Classic 2010", trailerId: "YoHD9XEInc0", trailerUrl: ytUrl("YoHD9XEInc0"), tags: ["nolan", "christopher nolan", "sci-fi", "heist", "leonardo dicaprio", "classic"], description: "A skilled thief who steals secrets from dreams is tasked with planting an idea inside a CEO's mind." },
  { id: "classic-17", title: "Interstellar", image: "assets/classic17.jpg", genre: "Sci-Fi Drama", year: 2014, releaseTag: "Classic 2014", trailerId: "zSWdZVtXT7E", trailerUrl: ytUrl("zSWdZVtXT7E"), tags: ["nolan", "christopher nolan", "sci-fi", "space", "classic"], description: "Explorers travel through a wormhole in space to secure humanity's survival." },
  { id: "classic-18", title: "The Matrix", image: "assets/classic18.jpg", genre: "Sci-Fi Action", year: 1999, releaseTag: "Classic 1999", trailerId: "vKQi3bBA1y8", trailerUrl: ytUrl("vKQi3bBA1y8"), tags: ["sci-fi", "action", "keanu reeves", "cyberpunk", "classic"], description: "A hacker discovers the world is a simulated reality and joins a rebellion against its controllers." },
  { id: "classic-19", title: "Titanic", image: "assets/classic19.jpg", genre: "Romance Drama", year: 1997, releaseTag: "Classic 1997", trailerId: "kVrqfYjkTdQ", trailerUrl: ytUrl("kVrqfYjkTdQ"), tags: ["romance", "drama", "leonardo dicaprio", "james cameron", "classic"], description: "Two passengers from different worlds fall in love aboard the ill-fated RMS Titanic." },
  { id: "classic-20", title: "Avatar", image: "assets/classic20.jpg", genre: "Sci-Fi Adventure", year: 2009, releaseTag: "Classic 2009", trailerId: "5PSNL1qE6VY", trailerUrl: ytUrl("5PSNL1qE6VY"), tags: ["sci-fi", "adventure", "james cameron", "pandora", "classic"], description: "A paraplegic Marine dispatched to Pandora becomes torn between orders and protecting an alien world." },
  { id: "classic-21", title: "Jurassic Park", image: "assets/classic21.jpg", genre: "Adventure Sci-Fi", year: 1993, releaseTag: "Classic 1993", trailerId: "bx46tthKXmc", trailerUrl: ytUrl("bx46tthKXmc"), tags: ["dinosaurs", "adventure", "sci-fi", "steven spielberg", "classic"], description: "A wildlife theme park of cloned dinosaurs turns into a survival nightmare when security fails." },
  { id: "classic-22", title: "3 Idiots", image: "assets/classic22.jpg", genre: "Comedy Drama", year: 2009, releaseTag: "Classic 2009", trailerId: "zIKu9k50SDo", trailerUrl: ytUrl("zIKu9k50SDo"), tags: ["hindi", "bollywood", "comedy", "aamir khan", "drama", "classic"], description: "Two friends search for their long-lost college buddy who inspired them to think differently." },
  { id: "classic-23", title: "Dangal", image: "assets/classic23.jpg", genre: "Sports Drama", year: 2016, releaseTag: "2016 Hit", trailerId: "x_7YlGv9u1g", trailerUrl: ytUrl("x_7YlGv9u1g"), tags: ["hindi", "bollywood", "sports", "aamir khan", "drama", "classic"], description: "Former wrestler Mahavir Singh Phogat trains his daughters to become world-class champions." },
  { id: "classic-24", title: "RRR", image: "assets/classic24.jpg", genre: "Action Epic", year: 2022, releaseTag: "2022 Blockbuster", trailerId: "GY4BgdUSpbE", trailerUrl: ytUrl("GY4BgdUSpbE"), tags: ["indian", "hindi", "telugu", "action", "epic", "rajamouli"], description: "Two legendary Indian revolutionaries forge an unstoppable bond in a fight against British rule." },
];

const ALL_CATALOGUE = [...TRENDING, ...LATEST_MOVIES, ...CLASSIC_MOVIES];

const normText = (s) => String(s || "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
function editDistance(a, b, maxD = 2) {
  if (a === b) return 0;
  if (Math.abs(a.length - b.length) > maxD) return maxD + 1;
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const curr = [i];
    let rowMin = i;
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      const val = Math.min(prev[j] + 1, curr[j - 1] + 1, prev[j - 1] + cost);
      curr.push(val);
      if (val < rowMin) rowMin = val;
    }
    if (rowMin > maxD) return maxD + 1;
    prev = curr;
  }
  return prev[b.length];
}

function searchMovies(query, minRelated = 10) {
  const nq = normText(query);
  if (!nq) return ALL_CATALOGUE.map((m) => ({ ...m, matchKind: "match" }));
  const compactQ = nq.replace(/\s+/g, "");
  const qTokens = nq.split(" ").filter((t) => t.length >= 2);
  const merged = qTokens.slice(0, -1).map((t, i) => t + qTokens[i + 1]);
  const allQ = [...qTokens, ...merged];

  const scored = [];
  for (const m of ALL_CATALOGUE) {
    const ntitle = normText(m.title);
    const compactTitle = ntitle.replace(/\s+/g, "");
    const titleWords = ntitle.split(" ");
    const tags = (m.tags || []).map(normText);
    const tagWords = tags.flatMap((t) => t.split(" "));
    const ngenre = normText(m.genre);
    const ndesc = normText(m.description || "");
    const yearStr = String(m.year);

    let score = 0;
    if (ntitle.includes(nq) || compactTitle.includes(compactQ)) score += 120;
    else if (nq.includes(ntitle)) score += 70;

    for (const qt of allQ) {
      const maxD = qt.length >= 5 ? 2 : 1;
      if (titleWords.includes(qt) || compactTitle.includes(qt)) score += 36;
      else if (titleWords.some((tw) => tw.length >= 3 && (tw.startsWith(qt) || qt.startsWith(tw)))) score += 24;
      else if (titleWords.some((tw) => tw.length >= 3 && editDistance(qt, tw, maxD) <= maxD)) score += 22;

      if (tags.some((t) => t.includes(qt) || t.replace(/\s+/g, "").includes(qt))) score += 24;
      else if (tagWords.some((tw) => tw.length >= 4 && editDistance(qt, tw, maxD) <= maxD)) score += 14;

      if (ngenre.includes(qt)) score += 14;
      if (qt === yearStr) score += 18;
      if (ndesc.includes(qt)) score += 6;
    }
    if (score > 0) scored.push({ score, m });
  }

  scored.sort((a, b) => b.score - a.score || b.m.year - a.m.year || a.m.title.localeCompare(b.m.title));
  const results = scored.map(({ m }) => ({ ...m, matchKind: "match" }));

  if (results.length > 0 && results.length < minRelated) {
    const seen = new Set(results.map((m) => String(m.id)));
    const seedTags = new Set();
    const seedGenres = new Set();
    for (const m of results.slice(0, 3)) {
      for (const t of m.tags || []) for (const w of normText(t).split(" ")) seedTags.add(w);
      for (const g of normText(m.genre).split(" ")) seedGenres.add(g);
    }
    const rel = [];
    for (const m of ALL_CATALOGUE) {
      if (seen.has(String(m.id))) continue;
      const mTags = new Set((m.tags || []).flatMap((t) => normText(t).split(" ")));
      const mGenres = new Set(normText(m.genre).split(" "));
      let relScore = 0;
      for (const w of mTags) if (seedTags.has(w)) relScore += 10;
      for (const g of mGenres) if (seedGenres.has(g)) relScore += 4;
      rel.push({ relScore, m });
    }
    rel.sort((a, b) => b.relScore - a.relScore || b.m.year - a.m.year || a.m.title.localeCompare(b.m.title));
    for (const { m } of rel) {
      if (results.length >= minRelated) break;
      results.push({ ...m, matchKind: "related" });
    }
  }
  return results;
}

const FEATURES = [
  { title: "Enjoy on your TV", text: "Watch on smart TVs, PlayStation, Xbox, Chromecast, Apple TV, Blu-ray players and more.", icon: "assets/simg1.png" },
  { title: "Download your shows to watch offline", text: "Save your favourites easily and always have something to watch.", icon: "assets/simg2.png" },
  { title: "Watch everywhere", text: "Stream unlimited movies and TV shows on your phone, tablet, laptop, and TV.", icon: "assets/simg3.png" },
  { title: "Create profiles for kids", text: "Send kids on adventures with their favourite characters in a space made just for them — free with your membership.", icon: "assets/simg4.png" },
];

const FAQ = [
  { q: "What is MovieMind2.0?", a: "MovieMind2.0 is a streaming service that offers a wide variety of award-winning TV shows, movies, anime and documentaries on thousands of internet-connected devices. You can watch as much as you want, whenever you want, without a single ad — all for one low monthly price." },
  { q: "How much does MovieMind2.0 cost?", a: "Watch MovieMind2.0 on your smartphone, tablet, smart TV, laptop, or streaming device, all for one fixed monthly fee. Plans range from ₹149 to ₹649 a month. No extra costs, no contracts." },
  { q: "Where can I watch?", a: "Watch anywhere, anytime. Sign in with your MovieMind2.0 account to watch instantly on the web from your personal computer or on any internet-connected device, including smart TVs, smartphones and tablets." },
  { q: "How do I cancel?", a: "MovieMind2.0 is flexible. There are no annoying contracts and no commitments. You can cancel your account online in two clicks, at any time." },
  { q: "Is MovieMind2.0 good for kids?", a: "The MovieMind2.0 Kids experience is included in your membership to give parents control while kids enjoy family-friendly TV shows and movies in their own space." },
];

function ensureDemoUser() {
  const db = loadDB();
  db.users = db.users || [];
  db.leads = db.leads || [];
  const email = DEMO_EMAIL.trim().toLowerCase();
  if (!db.users.some((u) => u.email === email)) {
    db.users.push({
      id: crypto.randomUUID(),
      email,
      passwordHash: hashPbkdf2(DEMO_PASSWORD),
      createdAt: new Date().toISOString(),
      watchlist: ["1", "latest-1", "latest-4"],
    });
    saveDB(db);
  }
}

// ---------- helpers ----------
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const normEmail = (e) => String(e || "").trim().toLowerCase();
const publicUser = (u) => ({ id: u.id, email: u.email, createdAt: u.createdAt });
const sign = (u) => jwt.sign({ sub: u.id, email: u.email }, SECRET, { expiresIn: "7d" });

const hits = new Map();
function rateLimit(max, windowMs) {
  return (req, res, next) => {
    const key = req.ip + req.path;
    const now = Date.now();
    const arr = (hits.get(key) || []).filter((t) => now - t < windowMs);
    if (arr.length >= max) return res.status(429).json({ error: "Too many attempts. Please wait a minute and try again." });
    arr.push(now);
    hits.set(key, arr);
    next();
  };
}

function auth(req, res, next) {
  const h = req.headers.authorization || "";
  const token = h.startsWith("Bearer ") ? h.slice(7) : null;
  if (!token) return res.status(401).json({ error: "Not signed in." });
  try {
    const payload = jwt.verify(token, SECRET);
    const user = loadDB().users.find((u) => u.id === payload.sub);
    if (!user) return res.status(401).json({ error: "Account not found." });
    req.user = user;
    next();
  } catch {
    res.status(401).json({ error: "Session expired. Please sign in again." });
  }
}

// ---------- app ----------
const app = express();
app.use(express.json({ limit: "10kb" }));

app.get("/api/trending", (req, res) => res.json(TRENDING));
app.get("/api/latest", (req, res) => res.json(LATEST_MOVIES));
app.get("/api/classics", (req, res) => res.json(CLASSIC_MOVIES));
app.get("/api/search", (req, res) => res.json(searchMovies(req.query.q || "")));
app.get("/api/features", (req, res) => res.json(FEATURES));
app.get("/api/faq", (req, res) => res.json(FAQ));

app.post("/api/auth/check-email", rateLimit(20, 60000), (req, res) => {
  const email = normEmail(req.body.email);
  if (!EMAIL_RE.test(email)) return res.status(400).json({ error: "Please enter a valid email address." });
  const db = loadDB();
  if (!db.leads.includes(email)) {
    db.leads.push(email);
    saveDB(db);
  }
  res.json({ email, exists: db.users.some((u) => u.email === email) });
});

app.post("/api/auth/register", rateLimit(10, 60000), async (req, res) => {
  const email = normEmail(req.body.email);
  const password = String(req.body.password || "");
  if (!EMAIL_RE.test(email)) return res.status(400).json({ error: "Please enter a valid email address." });
  if (password.length < 6 || password.length > 72) return res.status(400).json({ error: "Password must be 6–72 characters." });
  const db = loadDB();
  if (db.users.some((u) => u.email === email)) return res.status(409).json({ error: "An account with this email already exists. Please sign in." });
  const user = { id: crypto.randomUUID(), email, passwordHash: await bcrypt.hash(password, 10), createdAt: new Date().toISOString(), watchlist: [] };
  db.users.push(user);
  saveDB(db);
  res.status(201).json({ token: sign(user), user: publicUser(user) });
});

app.post("/api/auth/login", rateLimit(10, 60000), async (req, res) => {
  const email = normEmail(req.body.email);
  const password = String(req.body.password || "");
  const user = loadDB().users.find((u) => u.email === email);
  const ok = user && (await verifyPassword(password, user.passwordHash));
  if (!ok) return res.status(401).json({ error: "Incorrect email or password." });
  res.json({ token: sign(user), user: publicUser(user) });
});

app.get("/api/auth/me", auth, (req, res) => res.json({ user: publicUser(req.user) }));

app.get("/api/watchlist", auth, (req, res) => {
  const wl = new Set((req.user.watchlist || []).map(String));
  res.json(ALL_CATALOGUE.filter((m) => wl.has(String(m.id))));
});
app.post("/api/watchlist/:id", auth, (req, res) => {
  const itemId = String(req.params.id || "").trim();
  if (!ALL_CATALOGUE.some((m) => String(m.id) === itemId)) return res.status(404).json({ error: "Title not found." });
  const db = loadDB();
  const user = db.users.find((u) => u.id === req.user.id);
  user.watchlist = (user.watchlist || []).map(String);
  const i = user.watchlist.indexOf(itemId);
  if (i >= 0) user.watchlist.splice(i, 1);
  else user.watchlist.push(itemId);
  saveDB(db);
  res.json({ inList: i < 0, watchlist: user.watchlist });
});

app.use("/api", (req, res) => res.status(404).json({ error: "Not found." }));
app.use(express.static(path.join(__dirname, "public")));

app.use((err, req, res, next) => {
  if (err.type === "entity.parse.failed") return res.status(400).json({ error: "Invalid request." });
  console.error(err);
  res.status(500).json({ error: "Something went wrong." });
});

ensureDemoUser();

if (require.main === module) {
  app.listen(PORT, () => console.log(`MovieMind2.0 running at http://localhost:${PORT}`));
}
module.exports = app;
