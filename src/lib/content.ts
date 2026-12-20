export interface WorkspaceItem {
  id: 'flights' | 'deals' | 'tools' | 'gifts' | 'home' | 'product' | 'history' | 'hotels' | 'medicine';
  label: string;
  headline: string;
  summary: string;
  points: readonly string[];
  screenshot: string;
  screenshotAlt: string;
  icon: string;
  washClass: string;
  tourTime: number;
}

// Starts with Flights so the gallery contrasts cleanly with the hero tour opening.
export const WORKSPACES: readonly WorkspaceItem[] = [
  {
    id: 'flights',
    label: 'Flights',
    headline: 'Spot the cheapest travel dates before you book',
    summary:
      'Compare domestic routes like BLR to DEL and international flights with a lowest-fare date strip and Ask HatkeBot built right into the results.',
    points: [
      'Read the lowest fare for every nearby date without re-running searches.',
      'Filter airlines, stops, and departure slots without popups crowding the list.',
      'Ask HatkeBot to compare routes while you narrow down timings.'
    ],
    screenshot: '/media/flights.webp',
    screenshotAlt: 'Buyhatke desktop Flights screen showing BLR to DEL lowest fare calendar',
    icon: '/media/Glass-flights.svg',
    washClass: 'wash-flights',
    tourTime: 13.34
  },
  {
    id: 'deals',
    label: 'Deals',
    headline: 'See genuine price drops instead of inflated sale tags',
    summary:
      'Filter live electronics, fashion, and home offers across Indian stores and verify any link against its real price history in seconds.',
    points: [
      'Filter by store, category, price drop size, or budget in one clean row.',
      'Paste any Amazon, Flipkart, Myntra, or AJIO link to verify its real trend.',
      'Scan Top picks and daily drops side by side without distracting ads.'
    ],
    screenshot: '/media/deals.webp',
    screenshotAlt: 'Buyhatke desktop Deals screen listing verified price drops across stores',
    icon: '/media/Glass-ticket.svg',
    washClass: 'wash-deals',
    tourTime: 3.34
  },
  {
    id: 'tools',
    label: 'Tools',
    headline: 'Compare food, groceries, rides, medicine, and hotels',
    summary:
      'Go beyond e-commerce links with everyday Indian price comparisons, target drop alerts, Saved trackers, and Onelist in one launcher.',
    points: [
      'Compare restaurant totals, grocery carts, medicines, cabs, and hotel stays.',
      'Track watched items with Price alerts, Saved lists, and Verified deals.',
      'Switch utilities directly from the left sidebar instead of juggling tabs.'
    ],
    screenshot: '/media/tools.webp',
    screenshotAlt: 'Buyhatke desktop All Tools screen with Food Compare and Hotels utilities',
    icon: '/media/Glass-saved.svg',
    washClass: 'wash-tools',
    tourTime: 6.67
  },
  {
    id: 'gifts',
    label: 'Gifts',
    headline: 'Find discounted gift cards for your favourite brands',
    summary:
      'Pick up discounted vouchers for Swiggy One, Flipkart, Amazon Pay, Croma, Lenskart, and Myntra to save extra on brands you already buy.',
    points: [
      'Browse shopping, dining, electronics, and travel brand vouchers in one view.',
      'Combine discounted gift cards with store sales and bank offers.',
      'Keep every purchased voucher ready inside the Gifts tab.'
    ],
    screenshot: '/media/gifts.webp',
    screenshotAlt: 'Buyhatke desktop Gift cards screen featuring major Indian brand vouchers',
    icon: '/media/Glass-gift.svg',
    washClass: 'wash-gifts',
    tourTime: 10
  },
  {
    id: 'home',
    label: 'Home',
    headline: 'Shop major Indian stores with price history built in',
    summary:
      'Launch Super Browse for Amazon, Flipkart, Myntra, and AJIO with coupons, bank offers, Deepest drops, and Command+K link lookup ready from start.',
    points: [
      'Open Super Browse so price graphs and coupons ride along as you shop.',
      'Jump straight to Deepest drops and Deal in focus when you launch the app.',
      'Paste any product URL with Command+K to inspect its history immediately.'
    ],
    screenshot: '/media/home.webp',
    screenshotAlt: 'Buyhatke desktop Home screen with Super Browse and Deepest drops',
    icon: '/media/Glass-shop.svg',
    washClass: 'wash-home',
    tourTime: 0
  },
{
  "id": "product",
  "label": "Products",
  "headline": "Is the Sony WH-1000XM5 a good buy?",
  "summary": "Check the current price alongside bank offers and a deal score before opening Amazon.",
  "points": [
    "See the product from every angle",
    "Compare the price with its recent range",
    "Check eligible card offers"
  ],
  "screenshot": "/media/product.webp",
  "screenshotAlt": "Is the Sony WH-1000XM5 a good buy? Check the current price alongside bank offers and a deal score before opening Amazon.",
  "icon": "/media/Glass-lens.svg",
  "washClass": "wash-home",
  "tourTime": -1
},
{
  "id": "history",
  "label": "History",
  "headline": "See the price behind the discount.",
  "summary": "Follow the headphones over time to see when the price dropped and how long it stayed there.",
  "points": [
    "Switch between time ranges",
    "See the highest and lowest prices",
    "Compare today’s price with the average"
  ],
  "screenshot": "/media/history.webp",
  "screenshotAlt": "See the price behind the discount. Follow the headphones over time to see when the price dropped and how long it stayed there.",
  "icon": "/media/Glass-spend.svg",
  "washClass": "wash-tools",
  "tourTime": -1
},
{
  "id": "hotels",
  "label": "Hotels",
  "headline": "A stay in North Goa. Which site has the best rate?",
  "summary": "Compare hotels for the same dates, then narrow the results by neighbourhood, rating and budget.",
  "points": [
    "Browse the grid or map",
    "Shortlist stays side by side",
    "Compare nightly rates across sites"
  ],
  "screenshot": "/media/hotels.webp",
  "screenshotAlt": "A stay in North Goa. Which site has the best rate? Compare hotels for the same dates, then narrow the results by neighbourhood, rating and budget.",
  "icon": "/media/Glass-hotels.svg",
  "washClass": "wash-gifts",
  "tourTime": -1
},
{
  "id": "medicine",
  "label": "Medicine",
  "headline": "Compare pharmacies near you.",
  "summary": "Look up a medicine in your city or switch to Lab tests to compare collection options.",
  "points": [
    "Search by product name",
    "Check delivery charges",
    "Compare lab prices by city"
  ],
  "screenshot": "/media/medicine.webp",
  "screenshotAlt": "Compare pharmacies near you. Look up a medicine in your city or switch to Lab tests to compare collection options.",
  "icon": "/media/Glass-medicine.svg",
  "washClass": "wash-tools",
  "tourTime": -1
}
] as const;

export interface TourScene {
  id: 'home' | 'deals' | 'tools' | 'gifts' | 'flights';
  label: string;
  time: number;
  timeLabel: string;
  caption: string;
  icon: string;
}

export const TOUR_SCENES: readonly TourScene[] = [
  {
    id: 'home',
    label: 'Home',
    time: 0,
    timeLabel: '0:00',
    caption: 'Super Browse across Indian stores with Deepest drops and link search.',
    icon: '/media/Glass-shop.svg'
  },
  {
    id: 'deals',
    label: 'Deals',
    time: 3.34,
    timeLabel: '0:03',
    caption: 'Verified markdowns across electronics, fashion, and home.',
    icon: '/media/Glass-ticket.svg'
  },
  {
    id: 'tools',
    label: 'Tools',
    time: 6.67,
    timeLabel: '0:07',
    caption: 'Compare food, groceries, rides, medicine, hotels, and price alerts.',
    icon: '/media/Glass-saved.svg'
  },
  {
    id: 'gifts',
    label: 'Gifts',
    time: 10,
    timeLabel: '0:10',
    caption: 'Discounted vouchers for Flipkart, Swiggy One, Amazon Pay, and Croma.',
    icon: '/media/Glass-gift.svg'
  },
  {
    id: 'flights',
    label: 'Flights',
    time: 13.34,
    timeLabel: '0:13',
    caption: 'Compare routes and lowest fare dates side by side.',
    icon: '/media/Glass-flights.svg'
  }
] as const;

export interface FaqItem {
  id: string;
  question: string;
  answer: string;
}

export const FAQ_ITEMS: readonly FaqItem[] = [
  {
    id: 'what-it-does',
    question: 'What can I do with the Buyhatke desktop app?',
    answer:
      'Buyhatke combines Super Browse with built-in price history and coupons, verified Deals across Indian stores, Flight fare calendars, everyday Compare tools for food, groceries, medicine, rides, and hotels, plus discounted brand Gift cards in one desktop app.'
  },
  {
    id: 'supported-systems',
    question: 'Which operating systems and chips are supported?',
    answer:
      'Preview packaging targets macOS 14 Sonoma and newer (Universal .dmg for Apple Silicon and Intel), Windows 10 and 11 on 64-bit x64, and desktop Linux .tar.gz builds for x64 and ARM64. Platforms currently in progress are marked Coming soon in the download table.'
  },
  {
    id: 'preview-builds',
    question: 'Why do macOS and Windows show a verification warning?',
    answer:
      'These packages are early preview builds. The macOS package is currently non-notarized and the Windows executable is unsigned, so your operating system displays its standard verification notice. Signed Windows builds and notarized macOS releases are planned for stable versions.'
  },
  {
    id: 'why-desktop',
    question: 'Why use a desktop app instead of browser tabs?',
    answer:
      'Comparing Indian retailers, watching price drops, checking gift vouchers, and searching flights usually splits across dozens of tabs. Keeping Buyhatke in its own app keeps shopping out of your work browser and makes switching tools immediate.'
  },
  {
    id: 'gift-cards-and-deals',
    question: 'Can I check price history and gift cards together?',
    answer:
      'Yes. Because Home, Deals, Tools, Flights, and Gifts share one sidebar, you can verify a product link price trend, spot real discounts, and pick up a matching brand gift voucher without losing your place.'
  },
  {
    id: 'updates',
    question: 'How do I get newer preview builds?',
    answer:
      'During the preview phase, updated packages are published directly on this download page. Return here whenever you want the latest available macOS, Windows, or Linux build while stable release packaging is finalized.'
  }
] as const;
