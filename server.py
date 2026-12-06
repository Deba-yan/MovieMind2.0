import base64
import hashlib
import hmac
import json
import mimetypes
import os
import re
import secrets
import threading
import time
import uuid
from datetime import datetime, timezone
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import parse_qs, unquote, urlparse

BASE_DIR = Path(__file__).resolve().parent
PUBLIC_DIR = BASE_DIR / "public"
DATA_DIR = BASE_DIR / "data"
DB_FILE = DATA_DIR / "db.json"
SECRET_FILE = DATA_DIR / ".secret"
PORT = int(os.environ.get("PORT", "3000"))

DEMO_EMAIL = os.environ.get("DEMO_EMAIL", "demo@moviemind.in")
DEMO_PASSWORD = os.environ.get("DEMO_PASSWORD", "Demo@Movie2026")

EMAIL_RE = re.compile(r"^[^\s@]+@[^\s@]+\.[^\s@]{2,}$")
DB_LOCK = threading.Lock()
HITS_LOCK = threading.Lock()
HITS: dict[str, list[float]] = {}


def yt_url(vid: str) -> str:
    return f"https://www.youtube.com/watch?v={vid}"


TRENDING = [
    {
        "id": "1",
        "rank": 1,
        "title": "Stranger Things",
        "image": "assets/img1.webp",
        "genre": "Sci-Fi Horror",
        "year": 2025,
        "trailerId": "PssKpzB0Ah0",
        "trailerUrl": yt_url("PssKpzB0Ah0"),
        "description": "The final chapter in Hawkins brings the battle against Vecna and the Upside Down to an epic climax.",
    },
    {
        "id": "2",
        "rank": 2,
        "title": "Raat Akeli Hai: The Bansal Murders",
        "image": "assets/img10.webp",
        "genre": "Crime Thriller",
        "year": 2025,
        "trailerId": "JRno64l5m6I",
        "trailerUrl": yt_url("JRno64l5m6I"),
        "description": "Inspector Jatil Yadav returns to untangle a chilling conspiracy inside the wealthy Bansal household.",
    },
    {
        "id": "3",
        "rank": 3,
        "title": "The Great Indian Kapil Show",
        "image": "assets/img2.webp",
        "genre": "Comedy",
        "year": 2025,
        "trailerId": "bftjfqS3v6k",
        "trailerUrl": yt_url("bftjfqS3v6k"),
        "description": "Kapil Sharma and his iconic comedy troupe bring star-studded interviews, sketches, and nonstop laughter.",
    },
    {
        "id": "4",
        "rank": 4,
        "title": "Jolly LL.B 3",
        "image": "assets/img3.webp",
        "genre": "Courtroom Comedy",
        "year": 2025,
        "trailerId": "eSgJ8PfSUSk",
        "trailerUrl": yt_url("eSgJ8PfSUSk"),
        "description": "Two rival Jollys collide in Judge Tripathi's courtroom in a high-stakes legal showdown.",
    },
    {
        "id": "5",
        "rank": 5,
        "title": "The Girlfriend",
        "image": "assets/img4.webp",
        "genre": "Romance Drama",
        "year": 2025,
        "trailerId": "TYiE5GwZUdE",
        "trailerUrl": yt_url("TYiE5GwZUdE"),
        "description": "A deeply emotional portrait of modern love, boundaries, and self-discovery.",
    },
    {
        "id": "6",
        "rank": 6,
        "title": "Single Papa",
        "image": "assets/img5.webp",
        "genre": "Family Comedy",
        "year": 2025,
        "trailerId": "WYhyxUbOLK8",
        "trailerUrl": yt_url("WYhyxUbOLK8"),
        "description": "A chaotic, heartwarming comedy about stepping up into unexpected single parenthood.",
    },
    {
        "id": "7",
        "rank": 7,
        "title": "Andhra King Taluka",
        "image": "assets/img6.webp",
        "genre": "Drama",
        "year": 2025,
        "trailerId": "oeY828c-AXo",
        "trailerUrl": yt_url("oeY828c-AXo"),
        "description": "An intense tale of fandom, ambition, and loyalty set against the vibrant world of Telugu cinema.",
    },
    {
        "id": "8",
        "rank": 8,
        "title": "Haq",
        "image": "assets/img7.webp",
        "genre": "Courtroom Drama",
        "year": 2025,
        "trailerId": "-x-e2evh3-c",
        "trailerUrl": yt_url("-x-e2evh3-c"),
        "description": "A gripping fight for justice, truth, and constitutional rights inside the courtroom.",
    },
    {
        "id": "9",
        "rank": 9,
        "title": "The Great Flood",
        "image": "assets/img8.webp",
        "genre": "Disaster Sci-Fi",
        "year": 2025,
        "trailerId": "SYF0MxHVAR0",
        "trailerUrl": yt_url("SYF0MxHVAR0"),
        "description": "On the last day of Earth as a catastrophic flood engulfs a high-rise, survival demands impossible choices.",
    },
    {
        "id": "10",
        "rank": 10,
        "title": "Saiyaara",
        "image": "assets/img9.webp",
        "genre": "Romance",
        "year": 2025,
        "trailerId": "9r-tT5IN0vg",
        "trailerUrl": yt_url("9r-tT5IN0vg"),
        "description": "An intense musical romance following two passionate souls bound by melody and destiny.",
    },
]

LATEST_MOVIES = [
    {
        "id": "latest-1",
        "title": "Avengers: Doomsday",
        "image": "assets/latest1.jpg",
        "genre": "Action Sci-Fi",
        "year": 2026,
        "releaseTag": "2026 Blockbuster",
        "trailerId": "irVNGjRFZGk",
        "trailerUrl": yt_url("irVNGjRFZGk"),
        "tags": ["avengers", "marvel", "mcu", "superhero", "spider-man"],
        "description": "Earth's Mightiest Heroes reunite across the multiverse to confront Doctor Doom.",
    },
    {
        "id": "latest-2",
        "title": "Spider-Man: Brand New Day",
        "image": "assets/latest2.jpg",
        "genre": "Action Adventure",
        "year": 2026,
        "releaseTag": "2026 Hit",
        "trailerId": "62bIsvRcPv0",
        "trailerUrl": yt_url("62bIsvRcPv0"),
        "tags": ["spider-man", "marvel", "mcu", "superhero", "peter parker", "tom holland", "sony"],
        "description": "Peter Parker begins a solitary new chapter in New York as dangerous threats emerge.",
    },
    {
        "id": "latest-3",
        "title": "The Odyssey",
        "image": "assets/latest3.jpg",
        "genre": "Epic Action Drama",
        "year": 2026,
        "releaseTag": "2026 Release",
        "trailerId": "Mzw2ttJD2qQ",
        "trailerUrl": yt_url("Mzw2ttJD2qQ"),
        "tags": ["nolan", "christopher nolan", "epic", "mythology"],
        "description": "Christopher Nolan's mythic adaptation of Homer's epic voyage across perilous seas.",
    },
    {
        "id": "latest-4",
        "title": "Dune: Part Three",
        "image": "assets/latest4.jpg",
        "genre": "Sci-Fi Epic",
        "year": 2026,
        "releaseTag": "New 2026",
        "trailerId": "NdvqHc56lE0",
        "trailerUrl": yt_url("NdvqHc56lE0"),
        "description": "Paul Atreides faces the monumental consequences of his galactic empire in the trilogy finale.",
    },
    {
        "id": "latest-5",
        "title": "Project Hail Mary",
        "image": "assets/latest5.jpg",
        "genre": "Sci-Fi Adventure",
        "year": 2026,
        "releaseTag": "2026 Release",
        "trailerId": "m08TxIsFTRI",
        "trailerUrl": yt_url("m08TxIsFTRI"),
        "description": "An astronaut awakens light-years from Earth on a lone mission to save humanity.",
    },
    {
        "id": "latest-6",
        "title": "Toy Story 5",
        "image": "assets/latest6.jpg",
        "genre": "Animation Family",
        "year": 2026,
        "releaseTag": "2026 Family",
        "trailerId": "c51ND9Hdbw0",
        "trailerUrl": yt_url("c51ND9Hdbw0"),
        "description": "Woody, Buzz, and the gang face a brand-new world where toys compete with modern tech.",
    },
    {
        "id": "latest-7",
        "title": "Supergirl",
        "image": "assets/latest7.jpg",
        "genre": "Superhero Action",
        "year": 2026,
        "releaseTag": "2026 Release",
        "trailerId": "s1-pfiVMKAs",
        "trailerUrl": yt_url("s1-pfiVMKAs"),
        "description": "Kara Zor-El embarks on a gritty cosmic quest across the universe.",
    },
    {
        "id": "latest-8",
        "title": "The Mandalorian and Grogu",
        "image": "assets/latest8.jpg",
        "genre": "Sci-Fi Adventure",
        "year": 2026,
        "releaseTag": "2026 Release",
        "trailerId": "_pa1KLXuW0Y",
        "trailerUrl": yt_url("_pa1KLXuW0Y"),
        "description": "Din Djarin and Grogu leap onto the big screen for a high-stakes galactic mission.",
    },
    {
        "id": "latest-9",
        "title": "Dhurandhar 2: The Revenge",
        "image": "assets/latest9.jpg",
        "genre": "Action Thriller",
        "year": 2026,
        "releaseTag": "2026 Action",
        "trailerId": "Pb2KJlBGids",
        "trailerUrl": yt_url("Pb2KJlBGids"),
        "description": "High-octane covert action returns as the mission escalates across borders.",
    },
    {
        "id": "latest-10",
        "title": "Toxic",
        "image": "assets/latest10.jpg",
        "genre": "Action Crime",
        "year": 2026,
        "releaseTag": "2026 Pan-India",
        "trailerId": "f5M1d7r2UNQ",
        "trailerUrl": yt_url("f5M1d7r2UNQ"),
        "description": "A stylized underworld fairy tale set against a ruthless coastal syndicate.",
    },
]

CLASSIC_MOVIES = [
    {
        "id": "classic-1",
        "title": "The Amazing Spider-Man",
        "image": "assets/classic1.jpg",
        "genre": "Superhero Action",
        "year": 2012,
        "releaseTag": "Classic 2012",
        "trailerId": "-tnxzJ0SSOw",
        "trailerUrl": yt_url("-tnxzJ0SSOw"),
        "tags": ["spider-man", "amazing spider-man", "marvel", "superhero", "peter parker", "andrew garfield", "sony"],
        "description": "Peter Parker uncovers a clue to his parents' disappearance and faces the Lizard as Spider-Man.",
    },
    {
        "id": "classic-2",
        "title": "The Amazing Spider-Man 2",
        "image": "assets/classic2.jpg",
        "genre": "Superhero Action",
        "year": 2014,
        "releaseTag": "Classic 2014",
        "trailerId": "nbp3Ra3Yp74",
        "trailerUrl": yt_url("nbp3Ra3Yp74"),
        "tags": ["spider-man", "amazing spider-man", "marvel", "superhero", "peter parker", "andrew garfield", "electro", "sony"],
        "description": "Spider-Man confronts Electro, Harry Osborn, and a formidable Oscorp conspiracy.",
    },
    {
        "id": "classic-3",
        "title": "Spider-Man",
        "image": "assets/classic3.jpg",
        "genre": "Superhero Action",
        "year": 2002,
        "releaseTag": "Classic 2002",
        "trailerId": "t06RUxPbp_c",
        "trailerUrl": yt_url("t06RUxPbp_c"),
        "tags": ["spider-man", "marvel", "superhero", "peter parker", "tobey maguire", "green goblin", "sony"],
        "description": "Bitten by a genetically altered spider, Peter Parker becomes New York's wall-crawling hero.",
    },
    {
        "id": "classic-4",
        "title": "Spider-Man 2",
        "image": "assets/classic4.jpg",
        "genre": "Superhero Action",
        "year": 2004,
        "releaseTag": "Classic 2004",
        "trailerId": "1s9Yln0YwCw",
        "trailerUrl": yt_url("1s9Yln0YwCw"),
        "tags": ["spider-man", "marvel", "superhero", "peter parker", "tobey maguire", "doc ock", "sony"],
        "description": "Peter Parker struggles to balance his double life while battling the brilliant Doctor Octopus.",
    },
    {
        "id": "classic-5",
        "title": "Spider-Man 3",
        "image": "assets/classic5.jpg",
        "genre": "Superhero Action",
        "year": 2007,
        "releaseTag": "Classic 2007",
        "trailerId": "e5wUilOeOmg",
        "trailerUrl": yt_url("e5wUilOeOmg"),
        "tags": ["spider-man", "marvel", "superhero", "peter parker", "tobey maguire", "venom", "sandman", "sony"],
        "description": "A mysterious black symbiote amplifies Spider-Man's powers as Sandman and Venom rise.",
    },
    {
        "id": "classic-6",
        "title": "Spider-Man: Homecoming",
        "image": "assets/classic6.jpg",
        "genre": "Superhero Adventure",
        "year": 2017,
        "releaseTag": "2017 Hit",
        "trailerId": "rk-dF1lIbIg",
        "trailerUrl": yt_url("rk-dF1lIbIg"),
        "tags": ["spider-man", "marvel", "mcu", "superhero", "peter parker", "tom holland", "iron man", "avengers"],
        "description": "Young Peter Parker tries to prove his worth as an Avenger while confronting the Vulture.",
    },
    {
        "id": "classic-7",
        "title": "Spider-Man: Far From Home",
        "image": "assets/classic7.jpg",
        "genre": "Superhero Adventure",
        "year": 2019,
        "releaseTag": "2019 Hit",
        "trailerId": "Nt9L1jCKGnE",
        "trailerUrl": yt_url("Nt9L1jCKGnE"),
        "tags": ["spider-man", "marvel", "mcu", "superhero", "peter parker", "tom holland", "mysterio", "avengers"],
        "description": "On a European school trip, Peter Parker teams up with Nick Fury against Mysterio.",
    },
    {
        "id": "classic-8",
        "title": "Spider-Man: No Way Home",
        "image": "assets/classic8.jpg",
        "genre": "Superhero Action",
        "year": 2021,
        "releaseTag": "2021 Blockbuster",
        "trailerId": "JfVOs4VSpmA",
        "trailerUrl": yt_url("JfVOs4VSpmA"),
        "tags": ["spider-man", "marvel", "mcu", "multiverse", "superhero", "tom holland", "andrew garfield", "tobey maguire"],
        "description": "When a spell fractures the multiverse, foes and Spider-Men from other worlds collide.",
    },
    {
        "id": "classic-9",
        "title": "Spider-Man: Into the Spider-Verse",
        "image": "assets/classic9.jpg",
        "genre": "Animation Superhero",
        "year": 2018,
        "releaseTag": "Oscar Winner",
        "trailerId": "g4Hbz2jLxvQ",
        "trailerUrl": yt_url("g4Hbz2jLxvQ"),
        "tags": ["spider-man", "spider-verse", "miles morales", "marvel", "animation", "superhero", "sony"],
        "description": "Teen Miles Morales becomes the Spider-Man of his universe and meets Spider-heroes across dimensions.",
    },
    {
        "id": "classic-10",
        "title": "Spider-Man: Across the Spider-Verse",
        "image": "assets/classic10.jpg",
        "genre": "Animation Superhero",
        "year": 2023,
        "releaseTag": "2023 Hit",
        "trailerId": "cqGjhVJWtEg",
        "trailerUrl": yt_url("cqGjhVJWtEg"),
        "tags": ["spider-man", "spider-verse", "miles morales", "marvel", "animation", "multiverse", "superhero"],
        "description": "Miles Morales catapults across the Multiverse into a society of Spider-People.",
    },
    {
        "id": "classic-11",
        "title": "Venom",
        "image": "assets/classic11.jpg",
        "genre": "Sci-Fi Action",
        "year": 2018,
        "releaseTag": "2018 Hit",
        "trailerId": "u9Mv98Gr5pY",
        "trailerUrl": yt_url("u9Mv98Gr5pY"),
        "tags": ["venom", "spider-man", "marvel", "sony", "symbiote", "superhero", "tom hardy"],
        "description": "Journalist Eddie Brock bonds with an alien symbiote that grants lethal superpowers.",
    },
    {
        "id": "classic-12",
        "title": "Avengers: Endgame",
        "image": "assets/classic12.jpg",
        "genre": "Action Sci-Fi",
        "year": 2019,
        "releaseTag": "Classic Hit",
        "trailerId": "TcMBFSGVi1c",
        "trailerUrl": yt_url("TcMBFSGVi1c"),
        "tags": ["avengers", "marvel", "mcu", "superhero", "iron man", "spider-man", "thanos"],
        "description": "The surviving Avengers assemble one final time to reverse Thanos's devastation.",
    },
    {
        "id": "classic-13",
        "title": "Avengers: Infinity War",
        "image": "assets/classic13.jpg",
        "genre": "Action Sci-Fi",
        "year": 2018,
        "releaseTag": "2018 Blockbuster",
        "trailerId": "6ZfuNTqbHE8",
        "trailerUrl": yt_url("6ZfuNTqbHE8"),
        "tags": ["avengers", "marvel", "mcu", "superhero", "iron man", "spider-man", "thanos"],
        "description": "Earth's Mightiest Heroes and the Guardians unite to stop Thanos from collecting the Infinity Stones.",
    },
    {
        "id": "classic-14",
        "title": "Iron Man",
        "image": "assets/classic14.jpg",
        "genre": "Superhero Action",
        "year": 2008,
        "releaseTag": "Classic 2008",
        "trailerId": "8ugaeA-nMTc",
        "trailerUrl": yt_url("8ugaeA-nMTc"),
        "tags": ["iron man", "marvel", "mcu", "avengers", "superhero", "tony stark"],
        "description": "Billionaire inventor Tony Stark builds a high-tech armored suit and launches the MCU.",
    },
    {
        "id": "classic-15",
        "title": "The Dark Knight",
        "image": "assets/classic15.jpg",
        "genre": "Action Crime",
        "year": 2008,
        "releaseTag": "Classic 2008",
        "trailerId": "EXeTwQWrcwY",
        "trailerUrl": yt_url("EXeTwQWrcwY"),
        "tags": ["batman", "dc", "superhero", "joker", "nolan", "christopher nolan", "classic"],
        "description": "Batman faces his greatest psychological and moral test when the Joker wreaks havoc on Gotham.",
    },
    {
        "id": "classic-16",
        "title": "Inception",
        "image": "assets/classic16.jpg",
        "genre": "Sci-Fi Thriller",
        "year": 2010,
        "releaseTag": "Classic 2010",
        "trailerId": "YoHD9XEInc0",
        "trailerUrl": yt_url("YoHD9XEInc0"),
        "tags": ["nolan", "christopher nolan", "sci-fi", "heist", "leonardo dicaprio", "classic"],
        "description": "A skilled thief who steals secrets from dreams is tasked with planting an idea inside a CEO's mind.",
    },
    {
        "id": "classic-17",
        "title": "Interstellar",
        "image": "assets/classic17.jpg",
        "genre": "Sci-Fi Drama",
        "year": 2014,
        "releaseTag": "Classic 2014",
        "trailerId": "zSWdZVtXT7E",
        "trailerUrl": yt_url("zSWdZVtXT7E"),
        "tags": ["nolan", "christopher nolan", "sci-fi", "space", "classic"],
        "description": "Explorers travel through a wormhole in space to secure humanity's survival.",
    },
    {
        "id": "classic-18",
        "title": "The Matrix",
        "image": "assets/classic18.jpg",
        "genre": "Sci-Fi Action",
        "year": 1999,
        "releaseTag": "Classic 1999",
        "trailerId": "vKQi3bBA1y8",
        "trailerUrl": yt_url("vKQi3bBA1y8"),
        "tags": ["sci-fi", "action", "keanu reeves", "cyberpunk", "classic"],
        "description": "A hacker discovers the world is a simulated reality and joins a rebellion against its controllers.",
    },
    {
        "id": "classic-19",
        "title": "Titanic",
        "image": "assets/classic19.jpg",
        "genre": "Romance Drama",
        "year": 1997,
        "releaseTag": "Classic 1997",
        "trailerId": "kVrqfYjkTdQ",
        "trailerUrl": yt_url("kVrqfYjkTdQ"),
        "tags": ["romance", "drama", "leonardo dicaprio", "james cameron", "classic"],
        "description": "Two passengers from different worlds fall in love aboard the ill-fated RMS Titanic.",
    },
    {
        "id": "classic-20",
        "title": "Avatar",
        "image": "assets/classic20.jpg",
        "genre": "Sci-Fi Adventure",
        "year": 2009,
        "releaseTag": "Classic 2009",
        "trailerId": "5PSNL1qE6VY",
        "trailerUrl": yt_url("5PSNL1qE6VY"),
        "tags": ["sci-fi", "adventure", "james cameron", "pandora", "classic"],
        "description": "A paraplegic Marine dispatched to Pandora becomes torn between orders and protecting an alien world.",
    },
    {
        "id": "classic-21",
        "title": "Jurassic Park",
        "image": "assets/classic21.jpg",
        "genre": "Adventure Sci-Fi",
        "year": 1993,
        "releaseTag": "Classic 1993",
        "trailerId": "bx46tthKXmc",
        "trailerUrl": yt_url("bx46tthKXmc"),
        "tags": ["dinosaurs", "adventure", "sci-fi", "steven spielberg", "classic"],
        "description": "A wildlife theme park of cloned dinosaurs turns into a survival nightmare when security fails.",
    },
    {
        "id": "classic-22",
        "title": "3 Idiots",
        "image": "assets/classic22.jpg",
        "genre": "Comedy Drama",
        "year": 2009,
        "releaseTag": "Classic 2009",
        "trailerId": "zIKu9k50SDo",
        "trailerUrl": yt_url("zIKu9k50SDo"),
        "tags": ["hindi", "bollywood", "comedy", "aamir khan", "drama", "classic"],
        "description": "Two friends search for their long-lost college buddy who inspired them to think differently.",
    },
    {
        "id": "classic-23",
        "title": "Dangal",
        "image": "assets/classic23.jpg",
        "genre": "Sports Drama",
        "year": 2016,
        "releaseTag": "2016 Hit",
        "trailerId": "x_7YlGv9u1g",
        "trailerUrl": yt_url("x_7YlGv9u1g"),
        "tags": ["hindi", "bollywood", "sports", "aamir khan", "drama", "classic"],
        "description": "Former wrestler Mahavir Singh Phogat trains his daughters to become world-class champions.",
    },
    {
        "id": "classic-24",
        "title": "RRR",
        "image": "assets/classic24.jpg",
        "genre": "Action Epic",
        "year": 2022,
        "releaseTag": "2022 Blockbuster",
        "trailerId": "GY4BgdUSpbE",
        "trailerUrl": yt_url("GY4BgdUSpbE"),
        "tags": ["indian", "hindi", "telugu", "action", "epic", "rajamouli"],
        "description": "Two legendary Indian revolutionaries forge an unstoppable bond in a fight against British rule.",
    },
]

ALL_CATALOGUE = TRENDING + LATEST_MOVIES + CLASSIC_MOVIES

FEATURES = [
    {
        "title": "Enjoy on your TV",
        "text": "Watch on smart TVs, PlayStation, Xbox, Chromecast, Apple TV, Blu-ray players and more.",
        "icon": "assets/simg1.png",
    },
    {
        "title": "Download your shows to watch offline",
        "text": "Save your favourites easily and always have something to watch.",
        "icon": "assets/simg2.png",
    },
    {
        "title": "Watch everywhere",
        "text": "Stream unlimited movies and TV shows on your phone, tablet, laptop, and TV.",
        "icon": "assets/simg3.png",
    },
    {
        "title": "Create profiles for kids",
        "text": "Send kids on adventures with their favourite characters in a space made just for them — free with your membership.",
        "icon": "assets/simg4.png",
    },
]

FAQ = [
    {
        "q": "What is MovieMind2.0?",
        "a": "MovieMind2.0 is a streaming service that offers a wide variety of award-winning TV shows, movies, anime and documentaries on thousands of internet-connected devices. You can watch as much as you want, whenever you want, without a single ad — all for one low monthly price.",
    },
    {
        "q": "How much does MovieMind2.0 cost?",
        "a": "Watch MovieMind2.0 on your smartphone, tablet, smart TV, laptop, or streaming device, all for one fixed monthly fee. Plans range from ₹149 to ₹649 a month. No extra costs, no contracts.",
    },
    {
        "q": "Where can I watch?",
        "a": "Watch anywhere, anytime. Sign in with your MovieMind2.0 account to watch instantly on the web from your personal computer or on any internet-connected device, including smart TVs, smartphones and tablets.",
    },
    {
        "q": "How do I cancel?",
        "a": "MovieMind2.0 is flexible. There are no annoying contracts and no commitments. You can cancel your account online in two clicks, at any time.",
    },
    {
        "q": "Is MovieMind2.0 good for kids?",
        "a": "The MovieMind2.0 Kids experience is included in your membership to give parents control while kids enjoy family-friendly TV shows and movies in their own space.",
    },
]


def _b64u_encode(data: bytes) -> str:
    return base64.urlsafe_b64encode(data).rstrip(b"=").decode("ascii")


def _b64u_decode(s: str) -> bytes:
    pad = "=" * (-len(s) % 4)
    return base64.urlsafe_b64decode(s + pad)


def get_secret() -> str:
    env = os.environ.get("JWT_SECRET")
    if env:
        return env
    if SECRET_FILE.exists():
        return SECRET_FILE.read_text(encoding="utf-8").strip()
    DATA_DIR.mkdir(parents=True, exist_ok=True)
    secret = secrets.token_hex(32)
    SECRET_FILE.write_text(secret, encoding="utf-8")
    return secret


SECRET = get_secret()


def hash_password(password: str) -> str:
    salt = secrets.token_hex(16)
    dk = hashlib.pbkdf2_hmac("sha256", password.encode("utf-8"), bytes.fromhex(salt), 120_000)
    return f"pbkdf2${salt}${dk.hex()}"


def verify_password(password: str, stored: str) -> bool:
    if not stored or not stored.startswith("pbkdf2$"):
        return False
    parts = stored.split("$")
    if len(parts) != 3:
        return False
    _, salt_hex, hash_hex = parts
    try:
        dk = hashlib.pbkdf2_hmac("sha256", password.encode("utf-8"), bytes.fromhex(salt_hex), 120_000)
    except ValueError:
        return False
    return hmac.compare_digest(dk.hex(), hash_hex)


def sign_jwt(user: dict) -> str:
    now = int(time.time())
    header = _b64u_encode(json.dumps({"alg": "HS256", "typ": "JWT"}, separators=(",", ":")).encode())
    payload = _b64u_encode(
        json.dumps(
            {"sub": user["id"], "email": user["email"], "iat": now, "exp": now + 7 * 86400},
            separators=(",", ":"),
        ).encode()
    )
    signing_input = f"{header}.{payload}".encode("ascii")
    sig = _b64u_encode(hmac.new(SECRET.encode("utf-8"), signing_input, hashlib.sha256).digest())
    return f"{header}.{payload}.{sig}"


def verify_jwt(token: str) -> dict | None:
    parts = token.split(".")
    if len(parts) != 3:
        return None
    header_b64, payload_b64, sig_b64 = parts
    signing_input = f"{header_b64}.{payload_b64}".encode("ascii")
    expected_sig = _b64u_encode(hmac.new(SECRET.encode("utf-8"), signing_input, hashlib.sha256).digest())
    if not hmac.compare_digest(sig_b64, expected_sig):
        return None
    try:
        payload = json.loads(_b64u_decode(payload_b64))
    except Exception:
        return None
    if payload.get("exp", 0) < int(time.time()):
        return None
    return payload


def load_db() -> dict:
    try:
        return json.loads(DB_FILE.read_text(encoding="utf-8"))
    except Exception:
        return {"users": [], "leads": []}


def save_db(db: dict) -> None:
    DATA_DIR.mkdir(parents=True, exist_ok=True)
    tmp = DB_FILE.with_suffix(".json.tmp")
    tmp.write_text(json.dumps(db, indent=2), encoding="utf-8")
    tmp.replace(DB_FILE)


def ensure_demo_user() -> None:
    with DB_LOCK:
        db = load_db()
        users = db.setdefault("users", [])
        db.setdefault("leads", [])
        email = DEMO_EMAIL.strip().lower()
        if not any(u.get("email") == email for u in users):
            users.append(
                {
                    "id": str(uuid.uuid4()),
                    "email": email,
                    "passwordHash": hash_password(DEMO_PASSWORD),
                    "createdAt": datetime.now(timezone.utc).isoformat(),
                    "watchlist": ["1", "latest-1", "latest-4"],
                }
            )
            save_db(db)


def norm_text(s: str) -> str:
    return re.sub(r"[^a-z0-9]+", " ", str(s or "").lower()).strip()


def edit_distance(a: str, b: str, max_d: int = 2) -> int:
    if a == b:
        return 0
    if abs(len(a) - len(b)) > max_d:
        return max_d + 1
    prev = list(range(len(b) + 1))
    for i, ca in enumerate(a, 1):
        curr = [i]
        row_min = i
        for j, cb in enumerate(b, 1):
            cost = 0 if ca == cb else 1
            val = min(prev[j] + 1, curr[j - 1] + 1, prev[j - 1] + cost)
            curr.append(val)
            if val < row_min:
                row_min = val
        if row_min > max_d:
            return max_d + 1
        prev = curr
    return prev[-1]


def search_movies(query: str, min_related: int = 10) -> list[dict]:
    nq = norm_text(query)
    if not nq:
        return [dict(m, matchKind="match") for m in ALL_CATALOGUE]
    compact_q = nq.replace(" ", "")
    q_tokens = [t for t in nq.split() if len(t) >= 2]
    merged_tokens = [q_tokens[i] + q_tokens[i + 1] for i in range(len(q_tokens) - 1)]
    all_q_tokens = q_tokens + merged_tokens

    scored: list[tuple[int, dict]] = []
    for m in ALL_CATALOGUE:
        ntitle = norm_text(m["title"])
        compact_title = ntitle.replace(" ", "")
        title_words = ntitle.split()
        tags = [norm_text(t) for t in m.get("tags", [])]
        tag_words = [w for t in tags for w in t.split()]
        ngenre = norm_text(m["genre"])
        ndesc = norm_text(m.get("description", ""))
        year_str = str(m["year"])

        score = 0
        if nq in ntitle or compact_q in compact_title:
            score += 120
        elif ntitle in nq:
            score += 70

        for qt in all_q_tokens:
            if qt in title_words or qt in compact_title:
                score += 36
            elif any(tw.startswith(qt) or qt.startswith(tw) for tw in title_words if len(tw) >= 3):
                score += 24
            elif any(edit_distance(qt, tw, 2 if len(qt) >= 5 else 1) <= (2 if len(qt) >= 5 else 1) for tw in title_words if len(tw) >= 3):
                score += 22

            if any(qt in t or qt in t.replace(" ", "") for t in tags):
                score += 24
            elif any(edit_distance(qt, tw, 2 if len(qt) >= 5 else 1) <= (2 if len(qt) >= 5 else 1) for tw in tag_words if len(tw) >= 4):
                score += 14

            if qt in ngenre:
                score += 14
            if qt == year_str:
                score += 18
            if qt in ndesc:
                score += 6

        if score > 0:
            scored.append((score, m))

    scored.sort(key=lambda pair: (-pair[0], -int(pair[1]["year"]), pair[1]["title"]))
    results = [dict(m, matchKind="match") for _, m in scored]

    if results and len(results) < min_related:
        seen_ids = {str(m["id"]) for m in results}
        seed_tags: set[str] = set()
        seed_genres: set[str] = set()
        for m in results[:3]:
            for t in m.get("tags", []):
                seed_tags.update(norm_text(t).split())
            seed_genres.update(norm_text(m["genre"]).split())

        related_candidates: list[tuple[int, dict]] = []
        for m in ALL_CATALOGUE:
            if str(m["id"]) in seen_ids:
                continue
            m_tags = {w for t in m.get("tags", []) for w in norm_text(t).split()}
            m_genres = set(norm_text(m["genre"]).split())
            rel_score = len(seed_tags & m_tags) * 10 + len(seed_genres & m_genres) * 4
            related_candidates.append((rel_score, m))

        related_candidates.sort(key=lambda pair: (-pair[0], -int(pair[1]["year"]), pair[1]["title"]))
        for _, m in related_candidates:
            if len(results) >= min_related:
                break
            results.append(dict(m, matchKind="related"))

    return results


def norm_email(email) -> str:
    return str(email or "").strip().lower()


def public_user(user: dict) -> dict:
    return {"id": user["id"], "email": user["email"], "createdAt": user["createdAt"]}


def rate_limited(ip: str, path: str, max_hits: int, window_sec: float = 60.0) -> bool:
    key = f"{ip}:{path}"
    now = time.monotonic()
    with HITS_LOCK:
        arr = [t for t in HITS.get(key, []) if now - t < window_sec]
        if len(arr) >= max_hits:
            HITS[key] = arr
            return True
        arr.append(now)
        HITS[key] = arr
        return False


class MovieMindHandler(BaseHTTPRequestHandler):
    protocol_version = "HTTP/1.1"

    def log_message(self, format: str, *args) -> None:
        pass

    def _send_json(self, status: int, data: dict | list) -> None:
        body = json.dumps(data).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(body)

    def _read_json(self) -> tuple[dict | None, str | None]:
        try:
            length = int(self.headers.get("Content-Length", "0"))
        except ValueError:
            return None, "Invalid request."
        if length > 10 * 1024:
            return None, "Payload too large."
        if length <= 0:
            return {}, None
        raw = self.rfile.read(length)
        try:
            data = json.loads(raw.decode("utf-8"))
            if not isinstance(data, dict):
                return None, "Invalid request."
            return data, None
        except Exception:
            return None, "Invalid request."

    def _auth_user(self) -> dict | None:
        h = self.headers.get("Authorization", "")
        if not h.startswith("Bearer "):
            self._send_json(401, {"error": "Not signed in."})
            return None
        payload = verify_jwt(h[7:].strip())
        if not payload:
            self._send_json(401, {"error": "Session expired. Please sign in again."})
            return None
        with DB_LOCK:
            db = load_db()
            user = next((u for u in db.get("users", []) if u.get("id") == payload.get("sub")), None)
        if not user:
            self._send_json(401, {"error": "Account not found."})
            return None
        return user

    def _client_ip(self) -> str:
        return self.client_address[0] if self.client_address else "127.0.0.1"

    def do_GET(self) -> None:
        parsed = urlparse(self.path)
        path = parsed.path

        if path == "/api/trending":
            return self._send_json(200, TRENDING)
        if path == "/api/latest":
            return self._send_json(200, LATEST_MOVIES)
        if path == "/api/classics":
            return self._send_json(200, CLASSIC_MOVIES)
        if path == "/api/search":
            qs = parse_qs(parsed.query)
            q = qs.get("q", [""])[0] or ""
            return self._send_json(200, search_movies(q))
        if path == "/api/features":
            return self._send_json(200, FEATURES)
        if path == "/api/faq":
            return self._send_json(200, FAQ)
        if path == "/api/auth/me":
            user = self._auth_user()
            if user:
                return self._send_json(200, {"user": public_user(user)})
            return
        if path == "/api/watchlist":
            user = self._auth_user()
            if not user:
                return
            wl = {str(x) for x in (user.get("watchlist") or [])}
            items = [m for m in ALL_CATALOGUE if str(m["id"]) in wl]
            return self._send_json(200, items)
        if path.startswith("/api/"):
            return self._send_json(404, {"error": "Not found."})

        self._serve_static(path)

    def do_POST(self) -> None:
        parsed = urlparse(self.path)
        path = parsed.path
        ip = self._client_ip()

        if path == "/api/auth/check-email":
            if rate_limited(ip, path, 20):
                return self._send_json(429, {"error": "Too many attempts. Please wait a minute and try again."})
            body, err = self._read_json()
            if err:
                return self._send_json(400, {"error": err})
            email = norm_email(body.get("email"))
            if not EMAIL_RE.match(email):
                return self._send_json(400, {"error": "Please enter a valid email address."})
            with DB_LOCK:
                db = load_db()
                if email not in db.setdefault("leads", []):
                    db["leads"].append(email)
                    save_db(db)
                exists = any(u.get("email") == email for u in db.get("users", []))
            return self._send_json(200, {"email": email, "exists": exists})

        if path == "/api/auth/register":
            if rate_limited(ip, path, 10):
                return self._send_json(429, {"error": "Too many attempts. Please wait a minute and try again."})
            body, err = self._read_json()
            if err:
                return self._send_json(400, {"error": err})
            email = norm_email(body.get("email"))
            password = str(body.get("password") or "")
            if not EMAIL_RE.match(email):
                return self._send_json(400, {"error": "Please enter a valid email address."})
            if len(password) < 6 or len(password) > 72:
                return self._send_json(400, {"error": "Password must be 6–72 characters."})
            with DB_LOCK:
                db = load_db()
                users = db.setdefault("users", [])
                if any(u.get("email") == email for u in users):
                    return self._send_json(409, {"error": "An account with this email already exists. Please sign in."})
                user = {
                    "id": str(uuid.uuid4()),
                    "email": email,
                    "passwordHash": hash_password(password),
                    "createdAt": datetime.now(timezone.utc).isoformat(),
                    "watchlist": [],
                }
                users.append(user)
                save_db(db)
            return self._send_json(201, {"token": sign_jwt(user), "user": public_user(user)})

        if path == "/api/auth/login":
            if rate_limited(ip, path, 10):
                return self._send_json(429, {"error": "Too many attempts. Please wait a minute and try again."})
            body, err = self._read_json()
            if err:
                return self._send_json(400, {"error": err})
            email = norm_email(body.get("email"))
            password = str(body.get("password") or "")
            with DB_LOCK:
                db = load_db()
                user = next((u for u in db.get("users", []) if u.get("email") == email), None)
            if not user or not verify_password(password, user.get("passwordHash", "")):
                return self._send_json(401, {"error": "Incorrect email or password."})
            return self._send_json(200, {"token": sign_jwt(user), "user": public_user(user)})

        if path.startswith("/api/watchlist/"):
            user = self._auth_user()
            if not user:
                return
            item_id = unquote(path[len("/api/watchlist/"):]).strip()
            if not any(str(m["id"]) == item_id for m in ALL_CATALOGUE):
                return self._send_json(404, {"error": "Title not found."})
            with DB_LOCK:
                db = load_db()
                db_user = next((u for u in db.get("users", []) if u.get("id") == user["id"]), None)
                if not db_user:
                    return self._send_json(401, {"error": "Account not found."})
                wl = [str(x) for x in (db_user.get("watchlist") or [])]
                if item_id in wl:
                    wl.remove(item_id)
                    in_list = False
                else:
                    wl.append(item_id)
                    in_list = True
                db_user["watchlist"] = wl
                save_db(db)
            return self._send_json(200, {"inList": in_list, "watchlist": wl})

        return self._send_json(404, {"error": "Not found."})

    def _serve_static(self, req_path: str) -> None:
        rel = unquote(req_path).lstrip("/")
        if not rel:
            rel = "index.html"
        target = (PUBLIC_DIR / rel).resolve()
        try:
            target.relative_to(PUBLIC_DIR.resolve())
        except ValueError:
            self.send_error(403)
            return
        if target.is_dir():
            target = target / "index.html"
        if not target.is_file():
            self.send_error(404)
            return
        ctype, _ = mimetypes.guess_type(str(target))
        if not ctype:
            ctype = "application/octet-stream"
        data = target.read_bytes()
        self.send_response(200)
        self.send_header("Content-Type", ctype)
        self.send_header("Content-Length", str(len(data)))
        self.end_headers()
        self.wfile.write(data)


def main() -> None:
    ensure_demo_user()
    server = ThreadingHTTPServer(("0.0.0.0", PORT), MovieMindHandler)
    print(f"MovieMind2.0 running at http://localhost:{PORT}", flush=True)
    server.serve_forever()


if __name__ == "__main__":
    main()
