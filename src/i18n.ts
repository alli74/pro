import { AR_TRANSLATIONS, type TranslationKey } from './i18n/ar';
import { EN_TRANSLATIONS } from './i18n/en';
import {
  formatCurrency,
  formatDate,
  formatDateTime,
  formatNumber,
  interpolate,
  pluralize,
  translateServerError,
  translateStrict,
  type Lang,
} from './i18n/format';

export type { Lang, TranslationKey };
export {
  AR_TRANSLATIONS,
  EN_TRANSLATIONS,
  formatCurrency,
  formatDate,
  formatDateTime,
  formatNumber,
  interpolate,
  pluralize,
  translateServerError,
  translateStrict,
};

export const TRANSLATIONS = {
  ar: AR_TRANSLATIONS,
  en: EN_TRANSLATIONS,
} as const;

const SEEDED_EN_SECTIONS: Record<
  string,
  {
    title: string;
    subtitle: string;
    kicker?: string;
    primaryCtaLabel?: string;
    secondaryCtaLabel?: string;
    ctaLabel?: string;
    badgeText?: string;
    placeholder?: string;
    buttonLabel?: string;
    items?: Array<{ title: string; description: string }>;
  }
> = {
  hero: {
    title: 'Make Your Own Custom Voice Figurine',
    subtitle:
      'Turn your photo into a hand-painted figurine on a plastic speaker base. Send us your photo and voice note (10 seconds max) on WhatsApp, and we will craft it exclusively for you.',
    kicker: '2b SAYS CUSTOM STUDIO',
    primaryCtaLabel: 'Send Photo & Voice on WhatsApp',
    secondaryCtaLabel: 'Browse Collection',
  },
  categories: {
    title: 'Collections',
    subtitle: '',
  },
  new_arrivals: {
    title: 'New Arrivals',
    subtitle: '',
  },
  promo_banner: {
    title: 'Add Your Own Voice to Any Figurine',
    subtitle: 'Use code PLAY10 at checkout for 10% off your first order.',
    ctaLabel: 'Shop Offers',
    badgeText: 'Custom Voice Base',
  },
  keychains_collection: {
    title: '3D Hero Keychains',
    subtitle: '',
  },
  best_sellers: {
    title: 'Best Sellers',
    subtitle: '',
  },
  featured_products: {
    title: 'Featured Editions',
    subtitle: '',
  },
  why_13playx: {
    title: 'Why 2b SAYS',
    subtitle: '',
    items: [
      { title: 'Hand-Painted Character', description: 'Sculpted with expressive Egyptian humor and fine studio detailing.' },
      { title: 'Built-In Plastic Speaker', description: 'Choose classic preloaded lines or record your own personal message (10 seconds max).' },
      { title: 'Made to Order', description: 'Crafted individually and delivered across Egypt in 8 to 10 business days.' },
      { title: 'Simple WhatsApp Ordering', description: 'No on-site payment needed — confirm your order and arrange your 50% deposit directly on WhatsApp.' },
    ],
  },
  newsletter: {
    title: 'New Release Alerts',
    subtitle: 'Be the first to hear when new figurines arrive.',
    placeholder: 'Enter your email address',
    buttonLabel: 'Subscribe',
  },
};

const SEEDED_EN_CATEGORIES: Record<string, { name: string; description: string }> = {
  'comedy-icons': { name: 'Comedy Icons', description: 'Classic Cairo street and cafe characters with built-in audio.' },
  'egyptian-home': { name: 'Egyptian Home', description: 'Beloved moments from everyday Egyptian family life.' },
  'viral-trends': { name: 'Viral Trends', description: 'Modern creators and internet moments brought to life.' },
  'shaabi-tarab': { name: 'Shaabi & Tarab', description: 'Icons of Egyptian music, weddings, and celebration.' },
  keychains: { name: 'Keychains', description: 'Sculpted 3D superhero keychains for keys and bags.' },
};

interface SeededProductLocale {
  name: string;
  short_description: string;
  full_description: string;
  dimensions: string;
  materials: string;
  care_info: string;
  specifications?: Array<{ label: string; value: string }>;
  tags?: string[];
  variantMap?: Record<string, { name: string; option_value: string }>;
}

const SEEDED_EN_PRODUCTS: Record<string, SeededProductLocale> = {
  safi: {
    name: 'Safi',
    short_description:
      'A bespoke hand-finished 3D caricature figurine mounted magnetically on a sleek matte dark brown USB-C rechargeable talking base by 2b SAYS.',
    full_description:
      'Turn unforgettable moments into a one-of-a-kind luxury keepsake with this custom collectible talking figurine by 2b SAYS — TOYS & GAMES. Expertly sculpted to capture true-to-life facial identity, expressive hair details, and chic everyday styling, each figurine is finished in rich hand-painted tones and pairs effortlessly with our signature matte dark brown circular audio base.\n\nDesigned for both display and emotion, the figurine attaches seamlessly via a hidden dual neodymium magnetic mount—keeping it firmly upright while allowing effortless placement and removal. Press the tactile side button to play your personal voice message through the built-in high-clarity speaker, powered by an internal USB Type-C rechargeable battery for clean, cord-free enjoyment.',
    dimensions:
      'Overall Assembled Size: 15.2 cm (H) × 12.6 cm (Ø) (152 × 126 mm) Figurine Size: 12.1 cm (H) × 5.5 cm (W) × 4.8 cm (D) (121 × 54.8 × 47.5 mm) Circular Audio Base: 12.6 cm (Diameter) × 3.1 cm (Height) (126 × 31 mm) Mounting: Dual flush neodymium magnetic mount (detachable & secure) Power & Audio: Built-in speaker, tactile side button, rechargeable via USB Type-C',
    materials: 'PLA',
    care_info:
      'Gentle Cleaning: Dust lightly using a soft, dry microfiber cloth or a clean soft-bristle brush. Avoid water, alcohol, perfumes, or abrasive cleaners on both the figurine and the matte base. Keep Away from Heat & Sunlight: Display indoors away from direct sunlight, radiators, or high temperatures (above 45°C) to preserve the finish, colors, and structure. Safe USB-C Charging: Charge using a standard 5V / 1A USB Type-C cable and adapter. Do not press the play button or operate the device while the charger is connected, and unplug once charging is complete. Magnetic Handling: Lift and place the figurine gently straight up and down onto the magnetic base—avoid dropping or snapping it forcefully to protect the shoes and base surface. Moisture Protection: Keep the audio base, speaker perforations, and USB-C port completely dry at all times. Collectible Notice: This is a handcrafted decorative collectible, not a children\'s toy. Keep out of reach of small children due to delicate details and internal neodymium magnets.',
  },
  'el-meallem-sultan': {
    name: 'El-Meallem Sultan',
    short_description: 'Classic Cairo cafe boss with mint tea, mounted on a plastic speaker base.',
    full_description:
      'El-Meallem Sultan wears his embroidered burgundy vest and trademark mustache while holding a glass of hot mint tea. Cast in hand-painted resin on a durable plastic speaker base, ready with classic lines or your own voice recording.',
    dimensions: '18 × 10 cm',
    materials: 'Hand-painted resin and durable plastic base',
    care_info: 'Wipe gently with a soft dry cloth.',
    specifications: [
      { label: 'Height', value: '18 cm including base' },
      { label: 'Base', value: 'Durable plastic with built-in speaker and button' },
    ],
    tags: ['El-Meallem Sultan', 'Comedy', 'Mint Tea', 'Gift', 'Trending'],
    variantMap: {
      '-STD': { name: 'Audio', option_value: 'Preloaded comedy lines' },
      '-VOC': { name: 'Audio', option_value: 'Custom voice recording (10s max)' },
    },
  },
  'tante-ensherah': {
    name: 'Tante Ensherah',
    short_description: 'Lowered sunglasses, Arabic coffee cup, and an unmistakable reaction.',
    full_description:
      'Dressed in an embroidered teal kaftan with lowered sunglasses and her morning coffee cup, Tante Ensherah captures a classic Egyptian moment. Mounted on a plastic speaker base for preloaded phrases or a custom message.',
    dimensions: '19 × 10 cm',
    materials: 'Hand-painted resin and durable plastic base',
    care_info: 'Dust gently with a soft brush or dry cloth.',
    specifications: [
      { label: 'Height', value: '19 cm including base' },
      { label: 'Base', value: 'Durable plastic with built-in speaker' },
    ],
    tags: ['Tante Ensherah', 'Comedy', 'Egyptian Home', 'Coffee', 'Viral'],
    variantMap: {
      '-STD': { name: 'Audio', option_value: 'Preloaded comedy lines' },
      '-VOC': { name: 'Audio', option_value: 'Custom voice recording (10s max)' },
    },
  },
  'el-osta-reda': {
    name: 'El-Osta Reda',
    short_description: 'Aviator shades, prayer beads, and Cairo’s most recognizable hand gesture.',
    full_description:
      'In aviator shades, a cap, and amber beads, El-Osta Reda freezes Cairo’s favorite storytelling gesture in hand-painted resin. Set on a rechargeable plastic speaker base made for ready-made humor or your own voice clip.',
    dimensions: '19 × 10 cm',
    materials: 'Durable resin and plastic audio base',
    care_info: 'Keep away from water and direct heat.',
    specifications: [
      { label: 'Height', value: '19 cm including base' },
      { label: 'Base', value: 'USB-C rechargeable plastic speaker' },
    ],
    tags: ['El-Osta Reda', 'Trending', 'Comedy', 'Cairo'],
    variantMap: {
      '-STD': { name: 'Audio', option_value: 'Preloaded comedy lines' },
      '-VOC': { name: 'Audio', option_value: 'Custom voice recording (10s max)' },
    },
  },
  'kimo-trend': {
    name: 'Kimo Trend',
    short_description: 'Content creator in a black and lime hoodie with a mini ring-light phone.',
    full_description:
      'Kimo Trend wears 2b SAYS streetwear, neck headphones, and a tiny phone ring light. Designed for desks and gaming setups, with preloaded viral audio or your own voice clip inside the plastic base.',
    dimensions: '19.5 × 10 cm',
    materials: 'Matte-finished resin and durable plastic base',
    care_info: 'Wipe with a dry lint-free cloth.',
    specifications: [
      { label: 'Height', value: '19.5 cm including base' },
      { label: 'Base', value: 'Durable plastic with built-in speaker' },
    ],
    tags: ['Kimo Trend', 'TikTok', 'Creator', 'Gaming', 'Comedy'],
    variantMap: {
      '-STD': { name: 'Audio', option_value: 'Preloaded trend sounds' },
      '-VOC': { name: 'Audio', option_value: 'Custom voice recording (10s max)' },
    },
  },
  'sett-el-kol': {
    name: 'El-Hagga Soad',
    short_description: 'The iconic Egyptian mom pose with her red slipper and floral apron.',
    full_description:
      'El-Hagga Soad brings warm Egyptian family humor to any shelf, sculpted in her floral house dress, reading glasses, and raised red slipper. Set on a plastic speaker base ready for classic lines or a personal message.',
    dimensions: '19 × 10 cm',
    materials: 'Hand-painted resin and durable plastic base',
    care_info: 'Wipe gently with a soft dry cloth.',
    specifications: [
      { label: 'Height', value: '19 cm including base' },
      { label: 'Base', value: 'Durable plastic with built-in speaker button' },
    ],
    tags: ['El-Hagga Soad', 'Egyptian Mom', 'Slipper', 'Egyptian Home'],
    variantMap: {
      '-STD': { name: 'Audio', option_value: 'Egyptian home comedy lines' },
      '-VOC': { name: 'Audio', option_value: 'Custom voice recording (10s max)' },
    },
  },
  'el-nigm-el-shaabi': {
    name: 'Hamada Abou El-Dahab',
    short_description: 'Shaabi wedding star in a sequined gold blazer with a golden microphone.',
    full_description:
      'Hamada Abou El-Dahab captures festive Egyptian wedding energy in a shimmering gold blazer, statement chain, and golden microphone. Mounted on a clear-sounding plastic speaker base for festive lines or custom audio.',
    dimensions: '20 × 10.5 cm',
    materials: 'Metallic-accented resin and durable plastic base',
    care_info: 'Brush gently while dry to protect the metallic finish.',
    specifications: [
      { label: 'Height', value: '20 cm including base' },
      { label: 'Base', value: 'Durable plastic with built-in speaker' },
    ],
    tags: ['Hamada Abou El-Dahab', 'Shaabi', 'Wedding', 'Comedy', 'Mic'],
    variantMap: {
      '-STD': { name: 'Audio', option_value: 'Festive comedy clips' },
      '-VOC': { name: 'Audio', option_value: 'Custom voice recording (10s max)' },
    },
  },
  'custom-your-figurine': {
    name: 'Your Custom Figurine',
    short_description:
      'The 2b SAYS flagship — hand-sculpted and painted in your exact likeness and outfit on a durable plastic voice speaker base.',
    full_description:
      'The smooth, featureless alabaster silhouette shown represents your bespoke studio canvas. Our sculptors hand-craft your real facial likeness, hairstyle, and outfit onto this signature collector form, mounted on a sleek cylindrical plastic speaker base with a tactile play button holding your personal voice message (up to 10 seconds).\n\nOnce confirmed, simply send us a clear photo and your 10-second voice recording on WhatsApp. Every custom piece is individually sculpted, hand-painted, and reviewed before protective delivery within 8 to 10 business days.',
    dimensions: '21 × 10.5 cm',
    materials: 'Hand-sculpted fine resin and durable plastic audio base',
    care_info: 'Wipe gently with a soft dry cloth away from moisture and direct heat.',
    specifications: [
      { label: 'Height', value: '21 cm including base' },
      { label: 'Customization', value: 'Full hand-sculpted likeness & outfit from your photo' },
      { label: 'Base', value: 'Durable plastic with built-in speaker and play button' },
      { label: 'Voice Duration', value: 'Up to 10 seconds' },
      { label: 'Production Time', value: '8 to 10 business days after photo & voice confirmation' },
    ],
    tags: ['Custom Figurine', 'Your Likeness', 'Bespoke Gift', 'Custom Voice', 'Flagship'],
    variantMap: {
      '-VOX': { name: 'Edition', option_value: 'Your Likeness + Custom Voice (10s max)' },
      '-LUX': { name: 'Edition', option_value: 'Likeness + Voice (10s) + Luxury Gift Box' },
    },
  },
  'tarab-star-edition': {
    name: 'Negmet El-Tarab',
    short_description: 'Flagship 2b SAYS studio edition in a beaded pearl kaftan on a plastic audio base.',
    full_description:
      'Our signature studio piece pairs delicate champagne beadwork and golden jewelry with a sleek matte plastic audio base. Press the button to play studio audio or your own recorded message.',
    dimensions: '22 × 11 cm',
    materials: 'Satin-finish resin and durable plastic base',
    care_info: 'Wipe gently with a soft dry cloth.',
    specifications: [
      { label: 'Height', value: '22 cm including base' },
      { label: 'Base', value: 'Durable plastic with built-in speaker and button' },
    ],
    tags: ['Negmet El-Tarab', 'Signature', 'Audio Base', 'Luxury Gift'],
    variantMap: {
      '-STD': { name: 'Audio', option_value: 'Preloaded studio audio' },
      '-VOC': { name: 'Audio', option_value: 'Custom voice recording (10s max)' },
    },
  },
  'batman-3d-keychain': {
    name: 'Batman 3D Keychain',
    short_description: 'Matte black 3D Batman keychain with bat charm and silicone strap.',
    full_description:
      'Sculpted in matte black with a gold utility belt, this 3D Batman keychain comes with a sturdy gunmetal ring and tear-resistant silicone wrist strap. Built for everyday carry on car keys and backpacks.',
    dimensions: '6.5 × 4.5 cm',
    materials: '3D soft PVC and rust-resistant coated metal',
    care_info: 'Wipe gently with a damp cloth.',
    specifications: [
      { label: 'Size', value: '6.5 cm figure height' },
      { label: 'Material', value: '3D PVC and metal keyring' },
    ],
    tags: ['Keychain', 'Batman', 'Superheroes', 'Gift', 'Keys'],
    variantMap: {
      '-RING': { name: 'Edition', option_value: 'Metal keyring only' },
      '-STRAP': { name: 'Edition', option_value: 'With silicone strap and clasp' },
    },
  },
  'spiderman-3d-keychain': {
    name: 'Spider-Man 3D Keychain',
    short_description: 'Web-shooting 3D Spider-Man keychain with an embossed red strap.',
    full_description:
      'Finished in glossy red and blue with raised web detailing, this 3D Spider-Man keychain pairs a black metal clasp with a matching patterned silicone wrist strap.',
    dimensions: '6.5 × 5 cm',
    materials: '3D soft PVC and black metal clasp',
    care_info: 'Wipe gently with a damp cloth.',
    specifications: [
      { label: 'Size', value: '6.5 cm figure height' },
      { label: 'Material', value: '3D PVC and metal keyring' },
    ],
    tags: ['Keychain', 'Spider-Man', 'Superheroes', 'Gift', 'Keys'],
    variantMap: {
      '-RING': { name: 'Edition', option_value: 'Metal keyring only' },
      '-STRAP': { name: 'Edition', option_value: 'With silicone strap and clasp' },
    },
  },
  'ironman-3d-keychain': {
    name: 'Iron Man 3D Keychain',
    short_description: 'Metallic crimson and gold 3D Iron Man keychain with a gold clasp.',
    full_description:
      'Detailed in metallic crimson and gold with a sculpted chest arc reactor, this 3D Iron Man keychain features a satin gold swivel clasp and crimson silicone wrist strap.',
    dimensions: '6.5 × 4 cm',
    materials: 'Metallic-finish PVC and gold-plated metal',
    care_info: 'Wipe dry with a soft cloth to preserve the shine.',
    specifications: [
      { label: 'Size', value: '6.5 cm figure height' },
      { label: 'Material', value: 'Metallic PVC and gold hardware' },
    ],
    tags: ['Keychain', 'Iron Man', 'Marvel', 'Superheroes', 'Keys'],
    variantMap: {
      '-RING': { name: 'Edition', option_value: 'Metal keyring only' },
      '-STRAP': { name: 'Edition', option_value: 'With silicone strap and clasp' },
    },
  },
  'deadpool-3d-keychain': {
    name: 'Deadpool 3D Keychain',
    short_description: 'Winking 3D Deadpool keychain with twin katanas and a braided strap.',
    full_description:
      'Sculpted in matte red and black with crossed mini katanas on his back, this expressive 3D Deadpool keychain comes with a gunmetal clasp and a braided red-and-black wrist cord.',
    dimensions: '6.5 × 4.5 cm',
    materials: '3D soft PVC and rust-resistant metal',
    care_info: 'Wipe gently with a dry or lightly damp cloth.',
    specifications: [
      { label: 'Size', value: '6.5 cm figure height' },
      { label: 'Material', value: 'Matte PVC and braided strap' },
    ],
    tags: ['Keychain', 'Deadpool', 'Comedy', 'Superheroes', 'Keys'],
    variantMap: {
      '-RING': { name: 'Edition', option_value: 'Metal keyring only' },
      '-STRAP': { name: 'Edition', option_value: 'With braided strap and clasp' },
    },
  },
  'hulk-3d-keychain': {
    name: 'Hulk 3D Keychain',
    short_description: 'Sculpted 3D Hulk keychain with a dark metal clasp and green strap.',
    full_description:
      'Finished in vivid emerald green with bold sculpted details, this 3D Hulk keychain pairs a solid gunmetal clasp with a deep green silicone wrist strap.',
    dimensions: '6.5 × 5.5 cm',
    materials: '3D soft PVC and gunmetal clasp',
    care_info: 'Wipe gently with a damp cloth.',
    specifications: [
      { label: 'Size', value: '6.5 cm figure height' },
      { label: 'Material', value: '3D PVC and metal keyring' },
    ],
    tags: ['Keychain', 'Hulk', 'Superheroes', 'Gift', 'Keys'],
    variantMap: {
      '-RING': { name: 'Edition', option_value: 'Metal keyring only' },
      '-STRAP': { name: 'Edition', option_value: 'With silicone strap and clasp' },
    },
  },
  'samurai-incense-holder': {
    name: 'Samurai Incense Stick Holder – Matte Black 3D Sculpted Ash Catcher',
    short_description:
      'Matte satin black 3D-sculpted Samurai warrior incense holder with an elongated oval ash-catcher tray and open through-hole katana hilt grip.',
    full_description:
      'Elevate your desk or living space with this Samurai Incense Holder. Sculpted with intricate Japanese armor details, the warrior holds your incense stick aloft like a katana blade over a sleek elongated oval ash-catcher tray. Crafted as a solid one-piece design with a clean open through-hole grip for effortless incense mounting and easy cleaning.\n\nKey Highlights:\n• Detailed sculpted Japanese Samurai armor and helmet craftsmanship.\n• Solid one-piece 3D-printed construction for stability and durability.\n• Open through-hole katana hilt grip for effortless incense stick mounting and cleaning.\n• Elongated oval ash-catcher tray with raised rim to keep surfaces completely clean.\n• Sleek Matte Satin Black finish tailored for modern desks, studios, and living spaces.',
    dimensions: 'Length: 25.0 cm × Width: 5.0 cm × Total Height: 10.3 cm (Tray Rim Height: 1.2 cm)',
    materials: 'High-Quality 3D Printed PLA — Matte Satin Black Finish',
    care_info:
      'Empty cooled ash after use and wipe gently with a soft dry or lightly damp cloth. Keep away from open flames and heat above 45°C to preserve the PLA finish.',
    specifications: [
      { label: 'Length', value: '25.0 cm' },
      { label: 'Width', value: '5.0 cm' },
      { label: 'Total Height', value: '10.3 cm' },
      { label: 'Tray Rim Height', value: '1.2 cm' },
      { label: 'Incense Hole Diameter', value: '2.0 mm (open through-hole, ~10° angle)' },
      { label: 'Finish', value: 'Matte Satin Black' },
      { label: 'Material', value: 'High-Quality 3D Printed PLA' },
    ],
    tags: ['Samurai', 'Incense Holder', 'Ash Catcher', 'Matte Black', 'Desk Decor', '3D Printed', 'Gift'],
  },
  'dachshund-hotdog-holder': {
    name: '2b SAYS Ceramic-Style Dachshund Hot Dog & Sandwich Holder — 3 Sizes Collection',
    short_description:
      'Glossy ceramic-inspired 3D-printed Dachshund hot dog & sandwich holder with a deep U-shaped back cavity and snap-in glossy black facial details — available in 3 sizes for Fino, Jumbo, and Baguette.',
    full_description:
      'Serve hot dogs, subs, and gourmet sandwiches in unforgettable style with the 2b SAYS Dachshund Hot Dog & Sandwich Holder!\n\nSculpted with continuous, glossy ceramic-inspired curves, an expressive smiling face, smooth floppy ears, and chubby rounded paws, this functional tabletop piece features a deep, smoothly rounded U-shaped back cavity that cradles your sandwich cleanly and upright. Engineered specifically for multi-color 3D printing, the glossy black facial details (nose, eyes, and raised arched eyebrows) are separate self-aligning connector parts for effortless snap-and-glue assembly with zero hand painting.\n\nAvailable in 3 real-world sizes tailored to everyday Fino rolls, Jumbo hot dog buns, and full-length Baguettes—each finished with the signature recessed 2b SAYS — TOYS & GAMES mark on the underside:\n• Small — Fino Roll (15–18 cm): Ideal for everyday Egyptian Fino rolls and kids’ sandwiches.\n• Medium — Jumbo Hot Dog (19–22 cm): Built for grilled hot dogs and loaded gourmet subs.\n• Large — Long Baguette (24–28 cm): Designed for full-length French/Egyptian baguettes packed with toppings.',
    dimensions: 'Small: 24.4 × 8.9 × 10.6 cm | Medium: 29.3 × 10.7 × 12.7 cm | Large: 34.2 × 12.5 × 14.8 cm',
    materials: 'High-Quality Multi-Color 3D Printed Ceramic-Style Glossy Finish (Caramel Beige + Glossy Black Details)',
    care_info:
      'Recommended with parchment liner paper under hot sandwiches. Hand-wash gently with lukewarm water and mild soap; not dishwasher or microwave safe.',
    specifications: [
      {
        label: 'Size 1 — Small (1.00×) Fino Roll',
        value: '15–18 cm Fino Roll | Inner Cavity: 14.2 × 5.7 × 3.1 cm (Top ~15.2 cm) | Outer: 24.4 × 8.9 × 10.6 cm | Connector Clearance: 0.25 mm',
      },
      {
        label: 'Size 2 — Medium (1.20×) Jumbo Fino',
        value: '19–22 cm Jumbo Hot Dog Bun | Inner Cavity: 17.0 × 6.8 × 3.7 cm (Top ~18.2 cm) | Outer: 29.3 × 10.7 × 12.7 cm | Connector Clearance: 0.30 mm',
      },
      {
        label: 'Size 3 — Large (1.40×) Long Baguette',
        value: '24–28 cm Egyptian Baguette | Inner Cavity: 19.8 × 8.0 × 4.3 cm (Top ~21.3 cm) | Outer: 34.2 × 12.5 × 14.8 cm | Connector Clearance: 0.35 mm',
      },
      {
        label: 'Color & Finish',
        value: 'Warm Caramel Beige Glossy Ceramic-Style Finish with Glossy Black Facial Details',
      },
      {
        label: 'Assembly & Detailing',
        value: 'Self-aligning separate snap-in connector parts (nose, eyes, arched eyebrows) for multi-color 3D printing with zero hand painting',
      },
      {
        label: 'Base & Studio Mark',
        value: 'Flat-bottomed paws for tabletop stability with recessed 2b SAYS — TOYS & GAMES mark underneath',
      },
    ],
    tags: ['Hot Dog Holder', 'Sandwich Holder', 'Dachshund', 'Tabletop Decor', 'Serving Tray', '3D Printed', 'Ceramic Style', 'Gift'],
    variantMap: {
      '-SM': { name: 'Size', option_value: 'Small — Fino Roll (15–18 cm)' },
      '-MD': { name: 'Size', option_value: 'Medium — Jumbo Hot Dog (19–22 cm)' },
      '-LG': { name: 'Size', option_value: 'Large — Long Baguette (24–28 cm)' },
    },
  },
};

const SEEDED_EN_CMS: Record<string, { title: string; subtitle: string; body_markdown: string }> = {
  'about-us': {
    title: 'About 2b SAYS',
    subtitle: 'Hand-painted Egyptian voice figurines and 3D keychains, made to order.',
    body_markdown: `2b SAYS crafts custom Egyptian comedy figurines on plastic speaker bases alongside sculpted 3D hero keychains.\n\nEvery piece is made to order and inspected by hand before protective nationwide shipping across Egypt.`,
  },
  'contact-us': {
    title: 'Contact & Support',
    subtitle: 'Reach our team directly by WhatsApp, phone, or email.',
    body_markdown: `WhatsApp and Phone: 01554941515\nEmail: support@2bsays.com\nHours: Saturday through Thursday, 10 AM to 8 PM Cairo time.\n\nPlease include your Order Number when reaching out about an existing order.`,
  },
  'privacy-policy': {
    title: 'Privacy Policy',
    subtitle: 'How we care for your order details at 2b SAYS.',
    body_markdown: `We collect only the information needed to craft and deliver your order, and we never sell or share customer details with third parties.`,
  },
  'terms-conditions': {
    title: 'Terms & Conditions',
    subtitle: 'Ordering, crafting, and payment terms.',
    body_markdown: `All prices are listed in Egyptian Pounds (EGP). There is no online payment on the website; custom production begins once your order is confirmed and a 50% deposit or full payment is arranged directly via WhatsApp.`,
  },
  'shipping-policy': {
    title: 'Shipping Policy',
    subtitle: 'Made to order and delivered within 8 to 10 business days.',
    body_markdown: `Every 2b SAYS piece is crafted individually when you order. Production and delivery across Egypt take 8 to 10 business days after confirmation.\n\nOrders over 4,000 EGP automatically receive free nationwide shipping.`,
  },
  'return-policy': {
    title: 'Return & Exchange Policy',
    subtitle: 'Prompt replacement for any transit damage.',
    body_markdown: `Please inspect your parcel when it arrives. If you notice any transit damage or audio issue, message us on WhatsApp at 01554941515 within 48 hours with clear photos so we can arrange a prompt replacement.`,
  },
};

const SEEDED_AR_SECTIONS: Record<
  string,
  {
    title: string;
    subtitle: string;
    kicker?: string;
    primaryCtaLabel?: string;
    secondaryCtaLabel?: string;
    ctaLabel?: string;
    badgeText?: string;
    placeholder?: string;
    buttonLabel?: string;
    items?: Array<{ title: string; description: string }>;
  }
> = {
  hero: {
    title: 'اصنع مجسمك الخاص بالصوت الذي تختاره',
    subtitle:
      'حوّل صورتك أو صورة من تحب إلى مجسم مرسوم يدويًا على قاعدة بلاستيكية بسماعة مدمجة. أرسل لنا صورتك وتسجيلك الصوتي (10 ثواني فقط) على واتساب، وسنصنعه خصيصًا لك.',
    kicker: 'استوديو 2b SAYS للتصميم الخاص',
    primaryCtaLabel: 'أرسل صورتك وصوتك على واتساب',
    secondaryCtaLabel: 'تصفح التشكيلة',
  },
  categories: {
    title: 'الأقسام',
    subtitle: '',
  },
  new_arrivals: {
    title: 'وصل حديثًا',
    subtitle: '',
  },
  promo_banner: {
    title: 'أضف صوتك الخاص على أي مجسم',
    subtitle: 'استخدم كود PLAY10 عند الدفع لخصم 10% على أول طلب.',
    ctaLabel: 'تصفح العروض',
    badgeText: 'قاعدة بالصوت الخاص',
  },
  keychains_collection: {
    title: 'ميداليات الأبطال 3D',
    subtitle: '',
  },
  best_sellers: {
    title: 'الأكثر مبيعًا',
    subtitle: '',
  },
  featured_products: {
    title: 'إصدارات مختارة',
    subtitle: '',
  },
  why_13playx: {
    title: 'لماذا 2b SAYS',
    subtitle: '',
    items: [
      { title: 'تفاصيل مرسومة يدويًا', description: 'شخصيات مصرية بلمسة كوميدية وتشطيب استوديو متقن.' },
      { title: 'قاعدة بلاستيكية بالصوت', description: 'اختر بين إفيهات جاهزة أو أضف تسجيلك الصوتي الخاص (حتى 10 ثواني).' },
      { title: 'تُصنع خصيصًا لك', description: 'نجهز كل قطعة عند الطلب مع توصيل خلال 8 إلى 10 أيام عمل.' },
      { title: 'تأكيد ودفع سهل عبر واتساب', description: 'لا يوجد دفع داخل الموقع — أكّد طلبك ورتّب ديبوزيت 50% مباشرة على واتساب.' },
    ],
  },
  newsletter: {
    title: 'تنبيهات الإصدارات الجديدة',
    subtitle: 'اشترك ليصلك إشعار فور طرح شخصيات جديدة.',
    placeholder: 'أدخل بريدك الإلكتروني',
    buttonLabel: 'اشترك',
  },
};

const SEEDED_AR_CATEGORIES: Record<string, { name: string; description: string }> = {
  'comedy-icons': {
    name: 'نجوم الكوميديا',
    description: 'شخصيات الشارع والقهوة المصرية بصوت مدمج.',
  },
  'egyptian-home': {
    name: 'البيت المصري',
    description: 'مواقف ولقطات لا تُنسى من قلب البيت المصري.',
  },
  'viral-trends': {
    name: 'تريندات السوشيال',
    description: 'شخصيات التريند وصنّاع المحتوى بلمسة كوميدية.',
  },
  'shaabi-tarab': {
    name: 'الطرب والأفراح',
    description: 'نجوم الطرب والأفراح الشعبية بقاعدة صوتية.',
  },
  keychains: {
    name: 'ميداليات 3D',
    description: 'ميداليات مجسمة للأبطال الخارقين للمفاتيح والشنط.',
  },
};

const SEEDED_AR_PRODUCTS: Record<string, SeededProductLocale> = {
  safi: {
    name: 'صافي (Safi)',
    short_description:
      'مجسم كاريكاتيري ثلاثي الأبعاد مُشطّب يدويًا بتصميم خاص، يُثبّت مغناطيسيًا فوق قاعدة صوتية دائرية أنيقة بلون بني داكن مطفي قابلة للشحن عبر USB-C من 2b SAYS.',
    full_description:
      'حوّل اللحظات التي لا تُنسى إلى تذكار فاخر وفريد من نوعه مع هذا المجسم الناطق المصنوع خصيصًا من 2b SAYS. صُمّم المجسم بعناية فائقة ليعكس الملامح الطبيعية وتفاصيل الشعر والإطلالة اليومية الأنيقة، مع تشطيب يدوي بألوان غنية وتناسق تام مع قاعدتنا الصوتية الدائرية المميزة باللون البني الداكن المطفي.\n\nصُمّم للعرض والاحتفاظ بأغلى الذكريات؛ حيث يُثبّت المجسم بسلاسة عبر حامل مغناطيسي مزدوج مخفي من النيوديميوم يبقيه ثابتًا بأمان مع سهولة الفك والتركيب. اضغط على الزر الجانبي لتشغيل رسالتك الصوتية الخاصة عبر السماعة المدمجة عالية الوضوح، مع بطارية داخلية قابلة لإعادة الشحن عبر USB-C لتجربة أنيقة بلا أسلاك.',
    dimensions:
      'المقاس الكلي بعد التركيب: 15.2 سم (ارتفاع) × 12.6 سم (قطر) • مقاس المجسم: 12.1 × 5.5 × 4.8 سم • القاعدة الصوتية الدائرية: قطر 12.6 سم × ارتفاع 3.1 سم • التثبيت: مغناطيس نيوديميوم مزدوج مخفي (قابل للفك وآمن) • الصوت والطاقة: سماعة مدمجة وزر تشغيل جانبي وشحن عبر USB-C',
    materials: 'خامة PLA فاخرة',
    care_info:
      'التنظيف اللطيف: يُنفض الغبار برفق بقطعة قماش ميكروفايبر جافة وناعمة أو فرشاة ناعمة؛ تجنب الماء والكحول والعطور والمنظفات الكاشطة. الحفظ بعيدًا عن الحرارة والشمس: يُعرض داخل المنزل بعيدًا عن أشعة الشمس المباشرة ودرجات الحرارة العالية (فوق 45° مئوية). الشحن الآمن عبر USB-C: يُشحن بكابل وشاحن قياسي 5V / 1A ولا يُضغط زر التشغيل أثناء توصيل الشاحن، ويُفصل فور اكتمال الشحن. التعامل المغناطيسي: ارفع المجسم وضعه برفق عموديًا على القاعدة دون إسقاطه بقوة. الحماية من الرطوبة: حافظ على جفاف القاعدة وفتحات السماعة ومنفذ USB-C دائمًا. تنبيه: قطعة ديكور وتجميع يدوية وليست لعبة للأطفال الصغار لاحتوائها على تفاصيل دقيقة ومغناطيس نيوديميوم داخلي.',
  },
  'el-meallem-sultan': {
    name: 'المعلم سلطان',
    short_description: 'شخصية القهوة البلدي بكوب الشاي بالنعناع فوق قاعدة بلاستيكية صوتية.',
    full_description:
      'يطل المعلم سلطان بالصديري النبيتي المطرز وشاربه المميز وكوب الشاي بالنعناع الساخن. قطعة من الريزن المرسوم يدويًا فوق قاعدة بلاستيكية بسماعة مدمجة، متاحة بإفيهات جاهزة أو بتسجيلك الصوتي الخاص.',
    dimensions: '18 × 10 سم',
    materials: 'ريزن مرسوم يدويًا وقاعدة بلاستيكية صوتية',
    care_info: 'يُمسح بلطف بقطعة قماش جافة وناعمة.',
    specifications: [
      { label: 'الارتفاع', value: '18 سم شامل القاعدة' },
      { label: 'القاعدة', value: 'بلاستيك متين بسماعة مدمجة وزر تشغيل' },
    ],
    tags: ['المعلم سلطان', 'كوميدي', 'شاي بالنعناع', 'هدية', 'تريند'],
    variantMap: {
      '-STD': { name: 'الصوت', option_value: 'إفيهات كوميدية جاهزة' },
      '-VOC': { name: 'الصوت', option_value: 'إضافة صوتك الخاص (10 ثواني)' },
    },
  },
  'tante-ensherah': {
    name: 'طنط إنشراح',
    short_description: 'النظارة المنخفضة وفنجان القهوة في أشهر رد فعل مصري كوميدي.',
    full_description:
      'تجمع طنط إنشراح بين القفطان الفيروزي المطرز وفنجان القهوة ونظرة الدهشة الشهيرة. قطعة مرسومة يدويًا على قاعدة بلاستيكية بسماعة، تناسب المكتب والمنزل بإفيهات جاهزة أو برسالتك الصوتية.',
    dimensions: '19 × 10 سم',
    materials: 'ريزن مرسوم يدويًا وقاعدة بلاستيكية صوتية',
    care_info: 'يُنظف بفرشاة ناعمة أو قماش جاف.',
    specifications: [
      { label: 'الارتفاع', value: '19 سم شامل القاعدة' },
      { label: 'القاعدة', value: 'بلاستيك متين بسماعة مدمجة' },
    ],
    tags: ['طنط إنشراح', 'كوميدي', 'البيت المصري', 'قهوة', 'تريند'],
    variantMap: {
      '-STD': { name: 'الصوت', option_value: 'إفيهات كوميدية جاهزة' },
      '-VOC': { name: 'الصوت', option_value: 'إضافة صوتك الخاص (10 ثواني)' },
    },
  },
  'el-osta-reda': {
    name: 'الأسطى رضا',
    short_description: 'الكاب ونظارة الأفياتور والسبحة وحركة اليد المصرية الشهيرة.',
    full_description:
      'يجسد الأسطى رضا روح الحكي في شوارع القاهرة بالكاب ونظارة الأفياتور والسبحة وحركته المعهودة. مرسوم يدويًا بتشطيب استوديو فوق قاعدة بلاستيكية صوتية قابلة لإعادة الشحن.',
    dimensions: '19 × 10 سم',
    materials: 'ريزن متين وقاعدة بلاستيكية صوتية',
    care_info: 'يُحفظ بعيدًا عن الماء والحرارة المباشرة.',
    specifications: [
      { label: 'الارتفاع', value: '19 سم شامل القاعدة' },
      { label: 'القاعدة', value: 'قاعدة بلاستيكية صوتية قابلة للشحن عبر USB-C' },
    ],
    tags: ['الأسطى رضا', 'تريند', 'كوميدي', 'شارع مصري'],
    variantMap: {
      '-STD': { name: 'الصوت', option_value: 'إفيهات كوميدية جاهزة' },
      '-VOC': { name: 'الصوت', option_value: 'إضافة صوتك الخاص (10 ثواني)' },
    },
  },
  'kimo-trend': {
    name: 'كيمو تريند',
    short_description: 'صانع المحتوى بالهودي الأسود والليموني والهاتف مع إضاءة الرينج لايت.',
    full_description:
      'يظهر كيمو تريند بهودي 2b SAYS والسماعة حول الرقبة والهاتف المزود برينج لايت. قطعة مثالية لمكاتب الجيمينج وصنّاع المحتوى، مع إمكانية اختيار أصوات التريند الجاهزة أو تسجيل صوتك.',
    dimensions: '19.5 × 10 سم',
    materials: 'ريزن بتشطيب مطفي وقاعدة بلاستيكية صوتية',
    care_info: 'يُمسح بقطعة قماش جافة وخالية من الوبر.',
    specifications: [
      { label: 'الارتفاع', value: '19.5 سم شامل القاعدة' },
      { label: 'القاعدة', value: 'بلاستيك متين بسماعة مدمجة' },
    ],
    tags: ['كيمو تريند', 'تيك توك', 'سوشيال ميديا', 'جيمينج', 'كوميدي'],
    variantMap: {
      '-STD': { name: 'الصوت', option_value: 'إفيهات تريند جاهزة' },
      '-VOC': { name: 'الصوت', option_value: 'إضافة صوتك الخاص (10 ثواني)' },
    },
  },
  'sett-el-kol': {
    name: 'الحاجة سعاد',
    short_description: 'ست الكل في أشهر لقطة مصرية بالمريلة المزهرة والشبشب الأحمر.',
    full_description:
      'تستحضر الحاجة سعاد أجواء البيت المصري بتفاصيل المريلة المطرزة والنظارة والشبشب الأحمر المرفوع. هدية دافئة وخفيفة الظل فوق قاعدة بلاستيكية صوتية يمكنك تسجيل رسالتك عليها أو اختيار أشهر جُملها.',
    dimensions: '19 × 10 سم',
    materials: 'ريزن مرسوم يدويًا وقاعدة بلاستيكية صوتية',
    care_info: 'يُمسح بلطف بقطعة قماش جافة وناعمة.',
    specifications: [
      { label: 'الارتفاع', value: '19 سم شامل القاعدة' },
      { label: 'القاعدة', value: 'بلاستيك متين بسماعة وزر تشغيل' },
    ],
    tags: ['الحاجة سعاد', 'ست الكل', 'ماما', 'الشبشب', 'البيت المصري'],
    variantMap: {
      '-STD': { name: 'الصوت', option_value: 'إفيهات البيت المصري' },
      '-VOC': { name: 'الصوت', option_value: 'إضافة صوتك الخاص (10 ثواني)' },
    },
  },
  'el-nigm-el-shaabi': {
    name: 'حمادة أبو الدهب',
    short_description: 'نجم الفرح الشعبي بالجاكيت الذهبي اللامع والمايكروفون.',
    full_description:
      'ينقل حمادة أبو الدهب بهجة الأفراح الشعبية بجاكيت الترتر الذهبي والمايكروفون والسلسلة ووقفة المسرح. مزود بقاعدة بلاستيكية بسماعة نقية لتشغيل الإفيهات الاحتفالية أو صوتك الخاص.',
    dimensions: '20 × 10.5 سم',
    materials: 'ريزن بلمسة ذهبية معدنية وقاعدة بلاستيكية صوتية',
    care_info: 'يُنظف بفرشاة جافة للحفاظ على اللمعة المعدنية.',
    specifications: [
      { label: 'الارتفاع', value: '20 سم شامل القاعدة' },
      { label: 'القاعدة', value: 'بلاستيك متين بسماعة مدمجة' },
    ],
    tags: ['حمادة أبو الدهب', 'فرح شعبي', 'تريند', 'كوميدي', 'مايك'],
    variantMap: {
      '-STD': { name: 'الصوت', option_value: 'إفيهات وأجواء فرح' },
      '-VOC': { name: 'الصوت', option_value: 'إضافة صوتك الخاص (10 ثواني)' },
    },
  },
  'custom-your-figurine': {
    name: 'مجسمك الخاص بشكلك',
    short_description:
      'المنتج الرئيسي من 2b SAYS — مجسم يُنحت ويُلوّن يدويًا بشكلك وملابسك المفضلة فوق قاعدة بلاستيكية صوتية بتسجيلك الخاص.',
    full_description:
      'النموذج المصمت المعروض يمثّل القالب الفني الفاخر الذي ينحت عليه فنانو استوديو 2b SAYS ملامحك الحقيقية وملابسك وتفاصيلك بدقة عالية، ليقف فوق قاعدة بلاستيكية أسطوانية أنيقة بسماعة مدمجة وزر تشغيل يحفظ صوتك أو رسالتك الصوتية (بحد أقصى 10 ثواني).\n\nبعد تأكيد الطلب، أرسل لنا صورتك الواضحة والتسجيل الصوتي (10 ثواني فقط) عبر واتساب، وسيتولى فريق النحت والتلوين اليدوي تنفيذ مجسمك الفريد ومراجعة تفاصيله قبل الشحن خلال 8 إلى 10 أيام عمل.',
    dimensions: '21 × 10.5 سم',
    materials: 'ريزن فني فاخر مرسوم يدويًا وقاعدة بلاستيكية صوتية متينة',
    care_info: 'يُمسح بلطف بقطعة قماش جافة وناعمة بعيدًا عن الماء والحرارة المباشرة.',
    specifications: [
      { label: 'الارتفاع', value: '21 سم شامل القاعدة' },
      { label: 'التخصيص', value: 'نحت يدوي كامل لملامحك وملابسك من صورتك' },
      { label: 'القاعدة', value: 'قاعدة بلاستيكية متينة بسماعة مدمجة وزر تشغيل' },
      { label: 'مدة التسجيل الصوتي', value: '10 ثواني فقط' },
      { label: 'مدة التنفيذ', value: '8 إلى 10 أيام عمل بعد إرسال الصورة والصوت' },
    ],
    tags: ['مجسم بشكلك', 'تصميم خاص', 'مجسم مخصص', 'هدية فاخرة', 'بصوتك', 'المنتج الرئيسي'],
    variantMap: {
      '-VOX': { name: 'التخصيص', option_value: 'مجسم بشكلك + صوتك الخاص (10 ثواني)' },
      '-LUX': { name: 'التخصيص', option_value: 'بشكلك وصوتك (10 ثواني) + علبة إهداء فاخرة' },
    },
  },
  'tarab-star-edition': {
    name: 'نجمة الطرب',
    short_description: 'الإصدار الخاص من استوديو 2b SAYS بالقفطان الأبيض المطرز على قاعدة بلاستيكية صوتية.',
    full_description:
      'القطعة الرئيسية في تشكيلة 2b SAYS بتفاصيل القفطان الأبيض والتطريز الذهبي الدقيق، تقف على قاعدة بلاستيكية أسطوانية أنيقة بسماعة مدمجة لتشغيل صوت الاستوديو أو رسالتك الخاصة.',
    dimensions: '22 × 11 سم',
    materials: 'ريزن بتشطيب ساتان وقاعدة بلاستيكية صوتية',
    care_info: 'يُمسح بلطف بقطعة قماش جافة وناعمة.',
    specifications: [
      { label: 'الارتفاع', value: '22 سم شامل القاعدة' },
      { label: 'القاعدة', value: 'بلاستيك متين بسماعة مدمجة وزر تشغيل' },
    ],
    tags: ['نجمة الطرب', 'إصدار خاص', 'قاعدة صوتية', 'هدية فاخرة'],
    variantMap: {
      '-STD': { name: 'الصوت', option_value: 'إصدار الصوت الجاهز' },
      '-VOC': { name: 'الصوت', option_value: 'إضافة صوتك الخاص (10 ثواني)' },
    },
  },
  'batman-3d-keychain': {
    name: 'ميدالية باتمان 3D',
    short_description: 'ميدالية باتمان مجسمة باللون الأسود المطفي مع ستراب سيليكون وشعار الخفاش.',
    full_description:
      'ميدالية باتمان ثلاثية الأبعاد بتفاصيل البدلة السوداء المطفية والحزام الذهبي، مزودة بحلقة معدنية متينة وستراب سيليكون مقاوم للقطع. اختيار عملي وأنيق لمفاتيح السيارة والحقائب.',
    dimensions: '6.5 × 4.5 سم',
    materials: 'سيليكون PVC ثلاثي الأبعاد ومعدن مطلي مقاوم للصدأ',
    care_info: 'تُمسح بلطف بقطعة قماش مبللة.',
    specifications: [
      { label: 'المقاس', value: '6.5 سم ارتفاع المجسم' },
      { label: 'الخامة', value: 'سيليكون PVC وحلقة معدن' },
    ],
    tags: ['ميدالية', 'باتمان', 'أبطال خارقين', 'هدية', 'مفاتيح'],
    variantMap: {
      '-RING': { name: 'الإصدار', option_value: 'حلقة معدنية فقط' },
      '-STRAP': { name: 'الإصدار', option_value: 'مع ستراب سيليكون ومشبك' },
    },
  },
  'spiderman-3d-keychain': {
    name: 'ميدالية سبايدر مان 3D',
    short_description: 'ميدالية سبايدر مان بوضعية إطلاق الشبكة وستراب أحمر منقوش.',
    full_description:
      'ميدالية سبايدر مان المجسمة بألوان أحمر وأزرق لامعة وتفاصيل شبكة بارزة، تأتي مع مشبك معدني أسود وستراب سيليكون أحمر للمفاتيح وحقائب الظهر.',
    dimensions: '6.5 × 5 سم',
    materials: 'سيليكون PVC ثلاثي الأبعاد ومشبك معدن أسود',
    care_info: 'تُمسح بلطف بقطعة قماش مبللة.',
    specifications: [
      { label: 'المقاس', value: '6.5 سم ارتفاع المجسم' },
      { label: 'الخامة', value: 'سيليكون PVC وحلقة معدن' },
    ],
    tags: ['ميدالية', 'سبايدر مان', 'أبطال خارقين', 'هدية', 'مفاتيح'],
    variantMap: {
      '-RING': { name: 'الإصدار', option_value: 'حلقة معدنية فقط' },
      '-STRAP': { name: 'الإصدار', option_value: 'مع ستراب سيليكون ومشبك' },
    },
  },
  'ironman-3d-keychain': {
    name: 'ميدالية آيرون مان 3D',
    short_description: 'ميدالية آيرون مان بلمسة معدنية حمراء وذهبية مع مشبك ذهبي.',
    full_description:
      'ميدالية آيرون مان ثلاثية الأبعاد بتشطيب معدني أحمر وذهبي وتفاصيل مفاعل الصدر، مزودة بحلقة ومشبك ذهبي مطفي مع ستراب سيليكون بلون نبيتي.',
    dimensions: '6.5 × 4 سم',
    materials: 'سيليكون PVC بلمسة معدنية ومعدن مطلي بالذهبي',
    care_info: 'تُمسح بقطعة قماش جافة للحفاظ على اللمعة.',
    specifications: [
      { label: 'المقاس', value: '6.5 سم ارتفاع المجسم' },
      { label: 'الخامة', value: 'سيليكون PVC ميتاليك ومعدن ذهبي' },
    ],
    tags: ['ميدالية', 'آيرون مان', 'مارفل', 'أبطال خارقين', 'مفاتيح'],
    variantMap: {
      '-RING': { name: 'الإصدار', option_value: 'حلقة معدنية فقط' },
      '-STRAP': { name: 'الإصدار', option_value: 'مع ستراب سيليكون ومشبك' },
    },
  },
  'deadpool-3d-keychain': {
    name: 'ميدالية ديدبول 3D',
    short_description: 'ميدالية ديدبول المجسمة بالسيفين وحبل مضفّر باللونين الأحمر والأسود.',
    full_description:
      'ميدالية ديدبول المجسمة بالغمزة الكوميدية والسيوف المتقاطعة على الظهر، مرفقة بمشبك معدني داكن وستراب مضفّر متين باللونين الأحمر والأسود.',
    dimensions: '6.5 × 4.5 سم',
    materials: 'سيليكون PVC ثلاثي الأبعاد ومعدن مقاوم للصدأ',
    care_info: 'تُمسح بلطف بقطعة قماش جافة أو مبللة قليلًا.',
    specifications: [
      { label: 'المقاس', value: '6.5 سم ارتفاع المجسم' },
      { label: 'الخامة', value: 'سيليكون PVC مطفي وستراب مضفّر' },
    ],
    tags: ['ميدالية', 'ديدبول', 'كوميدي', 'أبطال خارقين', 'مفاتيح'],
    variantMap: {
      '-RING': { name: 'الإصدار', option_value: 'حلقة معدنية فقط' },
      '-STRAP': { name: 'الإصدار', option_value: 'مع ستراب مضفّر ومشبك' },
    },
  },
  'hulk-3d-keychain': {
    name: 'ميدالية هالك 3D',
    short_description: 'ميدالية هالك المجسمة بوقفة القوة مع مشبك معدني وستراب أخضر.',
    full_description:
      'ميدالية هالك ثلاثية الأبعاد بتفاصيل واضحة ولون أخضر زاهٍ، تأتي مع حلقة ومشبك معدني متين وستراب سيليكون أخضر داكن مناسب لمفاتيح السيارة والحقائب.',
    dimensions: '6.5 × 5.5 سم',
    materials: 'سيليكون PVC ثلاثي الأبعاد ومشبك معدن داكن',
    care_info: 'تُمسح بلطف بقطعة قماش مبللة.',
    specifications: [
      { label: 'المقاس', value: '6.5 سم ارتفاع المجسم' },
      { label: 'الخامة', value: 'سيليكون PVC وحلقة معدن' },
    ],
    tags: ['ميدالية', 'هالك', 'أبطال خارقين', 'هدية', 'مفاتيح'],
    variantMap: {
      '-RING': { name: 'الإصدار', option_value: 'حلقة معدنية فقط' },
      '-STRAP': { name: 'الإصدار', option_value: 'مع ستراب سيليكون ومشبك' },
    },
  },
  'samurai-incense-holder': {
    name: 'مبخرة الساموراي لعيدان البخور – تصميم ثلاثي الأبعاد أسود مطفي',
    short_description:
      'مبخرة فنية يابانية ثلاثية الأبعاد لمحارب ساموراي يحمل عود البخور كسيف كاتانا فوق قاعدة بيضاوية ممدودة لالتقاط الرماد بالكامل بتشطيب أسود مطفي أنيق.',
    full_description:
      'أضف لمسة فنية يابانية فريدة لمكتبك أو منزلك مع مبخرة الساموراي المصممة بدقة عالية. يجسّد التصميم محارب ساموراي في وضعية قتالية يحمل عود البخور وكأنه سيف كاتانا فوق قاعدة بيضاوية ممدودة تلتقط الرماد بالكامل وتحافظ على نظافة المكان. المبخرة مطبوعة كقطعة واحدة متماسكة بالكامل بدون فواصل، ومزودة بفتحة نافذة مفتوحة من الجهتين في مقبض السيف لتثبيت عود البخور بزاوية مثالية وثابتة.\n\nأبرز المميزات:\n• تصميم فني مجسّم بتفاصيل دقيقة لدرع وخوذة الساموراي.\n• قطعة واحدة مدمجة بالكامل لثبات ومتانة عالية.\n• حامل بخور نافذ مفتوح من الجهتين لسهولة تركيب وتنظيف بقايا عود البخور.\n• قاعدة طويلة بحافة مرتفعة لالتقاط الرماد بالكامل ومنع تناثره.\n• تشطيب أسود مطفي/ساتان أنيق يناسب الديكور العصري والمكاتب وغرف المعيشة.',
    dimensions: 'الطول: 25 سم × العرض: 5 سم × الارتفاع الكلي: 10.3 سم (ارتفاع حافة القاعدة: 1.2 سم)',
    materials: 'خامة طباعة ثلاثية الأبعاد عالية الجودة (PLA) — أسود مطفي / ساتان',
    care_info:
      'تُفرّغ القاعدة من الرماد بعد أن يبرد تمامًا وتُمسح بقطعة قماش جافة أو مبللة خفيفًا. يُحفظ بعيدًا عن اللهب المباشر والحرارة العالية (فوق 45° مئوية).',
    specifications: [
      { label: 'الطول', value: '25 سم' },
      { label: 'العرض', value: '5 سم' },
      { label: 'الارتفاع الكلي', value: '10.3 سم' },
      { label: 'ارتفاع حافة القاعدة (وعاء الرماد)', value: '1.2 سم' },
      { label: 'قطر فتحة عود البخور', value: '2 مم (نافذة من الجهتين بزاوية ميل 10° تقريباً)' },
      { label: 'اللون والتشطيب', value: 'أسود مطفي / ساتان (Matte Satin Black)' },
      { label: 'الخامة', value: 'خامة طباعة ثلاثية الأبعاد عالية الجودة (PLA)' },
    ],
    tags: ['مبخرة', 'مبخرة ساموراي', 'حامل بخور', 'عيدان بخور', 'ديكور مكتب', 'طباعة ثلاثية الأبعاد', 'أسود مطفي', 'هدية'],
  },
  'dachshund-hotdog-holder': {
    name: 'حامل ساندوتشات هوت دوج داشهند — 2b SAYS (مقاسات العيش المصري)',
    short_description:
      'حامل ساندوتشات الهوت دوج والفينو والباجيت بتصميم كلب داشهند لامع شبيه بالسيراميك بلون كراميل بيج دافئ وتجويف عميق يثبّت الساندوتش بأناقة — متوفر بـ 3 مقاسات للعيش المصري.',
    full_description:
      'قدّم ساندوتشات الهوت دوج والفينو والباجيت بأشيك وألطف طريقة مع حامل الهوت دوج الداكسهاوند (Dachshund Hot Dog Holder) من 2b SAYS!\n\nتصميم مستوحى من السيراميك اللامع الفاخر بانحناءات ناعمة متصلة، ملامح وجه مبتسمة (:3) وسحبة بوز لطيفة وتفاصيل سوداء بارزة شديدة اللمعان (الأنف والعيون والحواجب)، مع تجويف عميق ومريح على ظهر الكلب يثبّت الساندوتش بدون ما يقع أو يبهدل الطبق — مثالي لتقديم ساندوتشات الهوت دوج، السجق، الشاورما، والفينو المحشي في البيت أو الكافيهات والمطاعم!\n\nمتوفر بـ 3 مقاسات مدروسة خصيصاً لمقاسات العيش المصري:\n• مقاس Small (فينو عادي 15–18 سم): مناسب للعيش الفينو المصري اليومي وساندوتشات الأطفال.\n• مقاس Medium (فينو جامبو / هوت دوج كبير 19–22 سم): المقاس المثالي لساندوتشات الهوت دوج المشوي والصوصات الغنية.\n• مقاس Large (باجيت مصري طويل 24–28 سم): مصمم للعيش الباجيت والفرنساوي الطويل والساندوتشات المليانة إضافات.\n\nمميزات التصميم والجودة:\n• مظهر ناعم ولامع شبيه بالسيراميك بلون كراميل بيج دافئ وخلفية نظيفة عصرية.\n• تجويف داخلي حقيقي بحواف مستديرة ناعمة يثبّت الساندوتش بثبات كامل.\n• تفاصيل الوجه السوداء (الأنف، العينان، الحاجبان) مصممة كقطع منفصلة بكونيكتورز تثبيت دقيقة لطباعة ثنائية اللون بدون تلوين يدوي وبأعلى دقة تشطيب.\n• قاعدة أرجل مستوية تماماً لثبات مثالي على السفرة أو الطبق، مع ختم لوجو 2b SAYS — TOYS & GAMES المحفور بدقة أسفل المجسم.',
    dimensions: 'Small: 24.4 × 8.9 × 10.6 سم | Medium: 29.3 × 10.7 × 12.7 سم | Large: 34.2 × 12.5 × 14.8 سم',
    materials: 'خامة طباعة ثلاثية الأبعاد عالية الجودة بتشطيب لامع شبيه بالسيراميك (كراميل بيج + تفاصيل سوداء لامعة)',
    care_info:
      'يُفضّل وضع ورقة زبدة أو منديل تقديم أسفل الساندوتش، ويُغسل يدويًا بماء فاتر وصابون لطيف دون غسالة أطباق أو ميكروويف للحفاظ على اللمعة.',
    specifications: [
      {
        label: 'مقاس Small (1.00×) — فينو عادي',
        value: 'عيش فينو مصري 15–18 سم | التجويف: 14.2 × 5.7 × 3.1 سم (فتحة عليا ~15.2 سم) | الأبعاد الخارجية: 24.4 × 8.9 × 10.6 سم | تخلوص الكونيكتورز: 0.25 mm',
      },
      {
        label: 'مقاس Medium (1.20×) — فينو جامبو',
        value: 'عيش فينو هوت دوج كبير 19–22 سم | التجويف: 17.0 × 6.8 × 3.7 سم (فتحة عليا ~18.2 سم) | الأبعاد الخارجية: 29.3 × 10.7 × 12.7 سم | تخلوص الكونيكتورز: 0.30 mm',
      },
      {
        label: 'مقاس Large (1.40×) — باجيت طويل',
        value: 'عيش باجيت / فرنساوي 24–28 سم | التجويف: 19.8 × 8.0 × 4.3 سم (فتحة عليا ~21.3 سم) | الأبعاد الخارجية: 34.2 × 12.5 × 14.8 سم | تخلوص الكونيكتورز: 0.35 mm',
      },
      {
        label: 'اللون والتشطيب',
        value: 'كراميل بيج دافئ لامع شبيه بالسيراميك مع تفاصيل وجه سوداء لامعة',
      },
      {
        label: 'تفاصيل التثبيت',
        value: 'قطع منفصلة بكونيكتورز تثبيت دقيقة (أنف، عينان، حاجبان) لطباعة ثنائية اللون بدون تلوين يدوي',
      },
      {
        label: 'القاعدة والعلامة',
        value: 'قاعدة أرجل مستوية لثبات مثالي مع ختم لوجو 2b SAYS — TOYS & GAMES المحفور أسفل المجسم',
      },
    ],
    tags: ['حامل ساندوتشات', 'حامل هوت دوج', 'داشهند', 'ديكور سفرة', 'تقديم طعام', 'كافيهات ومطاعم', 'طباعة ثلاثية الأبعاد', 'هدية'],
    variantMap: {
      '-SM': { name: 'المقاس', option_value: 'Small — فينو عادي (15–18 سم)' },
      '-MD': { name: 'المقاس', option_value: 'Medium — فينو جامبو / هوت دوج كبير (19–22 سم)' },
      '-LG': { name: 'المقاس', option_value: 'Large — باجيت مصري طويل (24–28 سم)' },
    },
  },
};

const SEEDED_AR_CMS: Record<string, { title: string; subtitle: string; body_markdown: string }> = {
  'about-us': {
    title: 'عن 2b SAYS',
    subtitle: 'مجسمات مصرية مرسومة يدويًا بالصوت وميداليات ثلاثية الأبعاد، تُصنع خصيصًا عند الطلب.',
    body_markdown: `نبتكر في 2b SAYS مجسمات كوميدية مصرية مرسومة يدويًا على قواعد بلاستيكية صوتية يمكنك تشغيل إفيهات جاهزة عليها أو إضافة صوتك الخاص، إلى جانب تشكيلة ميداليات ثلاثية الأبعاد للأبطال.\n\nتُصنع كل قطعة عند الطلب وتُراجع يدويًا قبل التغليف الواقي والشحن إلى جميع محافظات مصر.`,
  },
  'contact-us': {
    title: 'تواصل معنا',
    subtitle: 'فريقنا متاح لمساعدتك عبر واتساب أو الهاتف أو البريد الإلكتروني.',
    body_markdown: `واتساب والهاتف: 01554941515\nالبريد الإلكتروني: support@2bsays.com\nمواعيد العمل: من السبت إلى الخميس، من 10 صباحًا حتى 8 مساءً بتوقيت القاهرة.\n\nيرجى مشاركة رقم الطلب عند الاستفسار عن طلب قائم.`,
  },
  'privacy-policy': {
    title: 'سياسة الخصوصية',
    subtitle: 'كيف نحافظ على خصوصية بياناتك في 2b SAYS.',
    body_markdown: `نجمع فقط البيانات اللازمة لتجهيز طلبك وتوصيله، ولا نبيع بيانات العملاء أو نشاركها مع أي جهة خارجية.`,
  },
  'terms-conditions': {
    title: 'الشروط والأحكام',
    subtitle: 'شروط الطلب والتصنيع والدفع.',
    body_markdown: `جميع الأسعار بالجنيه المصري. لا يوجد دفع إلكتروني داخل الموقع؛ يبدأ تصنيع القطع المخصصة بعد تأكيد الطلب وترتيب ديبوزيت 50% أو سداد كامل المبلغ مباشرة عبر واتساب.`,
  },
  'shipping-policy': {
    title: 'سياسة الشحن والتوصيل',
    subtitle: 'تُصنع خصيصًا وتصلك خلال 8 إلى 10 أيام عمل.',
    body_markdown: `تُصنع جميع قطع 2b SAYS خصيصًا عند الطلب. تستغرق مدة التجهيز والتوصيل من 8 إلى 10 أيام عمل إلى جميع محافظات مصر بعد تأكيد الطلب.\n\nالطلبات التي تتجاوز 4,000 ج.م تحصل تلقائيًا على شحن مجاني.`,
  },
  'return-policy': {
    title: 'سياسة الاستبدال والاسترجاع',
    subtitle: 'استبدال سريع في حال وجود أي تلف أثناء الشحن.',
    body_markdown: `يرجى فحص الطرد عند الاستلام. في حال وجود أي تلف ناتج عن الشحن أو مشكلة في الصوت، تواصل معنا عبر واتساب على الرقم 01554941515 خلال 48 ساعة مع صور واضحة لنرتب لك استبدالًا سريعًا.`,
  },
};

export function getLocalizedSectionText(
  key: string,
  dbTitle: string,
  dbSubtitle: string,
  dbContent: Record<string, unknown>,
  lang: Lang,
  explicitEn?: { title_en?: string; subtitle_en?: string }
) {
  const en = SEEDED_EN_SECTIONS[key];
  const ar = SEEDED_AR_SECTIONS[key];
  const stringFields = [
    'kicker',
    'primaryCtaLabel',
    'secondaryCtaLabel',
    'ctaLabel',
    'badgeText',
    'placeholder',
    'buttonLabel',
  ] as const;

  if (lang === 'en') {
    const nextContent: Record<string, unknown> = { ...dbContent };
    if (en) {
      for (const field of stringFields) {
        const val = dbContent[field];
        if (en[field] !== undefined && ar && val === ar[field]) {
          nextContent[field] = en[field];
        }
      }
      if (en.items && ar?.items && JSON.stringify(dbContent.items) === JSON.stringify(ar.items)) {
        nextContent.items = en.items;
      }
    }
    const useEnTitle = Boolean(en && ar && dbTitle === ar.title);
    const useEnSubtitle = Boolean(en && ar && dbSubtitle === ar.subtitle);
    return {
      title: explicitEn?.title_en?.trim() || (useEnTitle && en ? en.title : dbTitle),
      subtitle: explicitEn?.subtitle_en?.trim() || (useEnSubtitle && en ? en.subtitle : dbSubtitle),
      content: nextContent,
    };
  }

  if (lang === 'ar' && ar) {
    const nextContent: Record<string, unknown> = { ...dbContent };
    for (const field of stringFields) {
      const val = dbContent[field];
      if (ar[field] !== undefined && en && val === en[field]) {
        nextContent[field] = ar[field];
      }
    }
    if (ar.items && en?.items && JSON.stringify(dbContent.items) === JSON.stringify(en.items)) {
      nextContent.items = ar.items;
    }
    return {
      title: en && dbTitle === en.title ? ar.title : dbTitle,
      subtitle: en && dbSubtitle === en.subtitle ? ar.subtitle : dbSubtitle,
      content: nextContent,
    };
  }

  return { title: dbTitle, subtitle: dbSubtitle, content: dbContent };
}

export function getLocalizedCategoryText(
  slug: string,
  dbName: string,
  dbDesc: string,
  lang: Lang,
  explicitEn?: { name_en?: string; description_en?: string }
) {
  if (lang === 'en') {
    const en = SEEDED_EN_CATEGORIES[slug];
    const ar = SEEDED_AR_CATEGORIES[slug];
    return {
      name: explicitEn?.name_en?.trim() || (en && ar && dbName === ar.name ? en.name : dbName),
      description:
        explicitEn?.description_en?.trim() || (en && ar && dbDesc === ar.description ? en.description : dbDesc),
    };
  }
  if (lang === 'ar' && SEEDED_AR_CATEGORIES[slug]) {
    const en = SEEDED_EN_CATEGORIES[slug];
    const ar = SEEDED_AR_CATEGORIES[slug];
    return {
      name: en && dbName === en.name ? ar.name : dbName,
      description: en && dbDesc === en.description ? ar.description : dbDesc,
    };
  }
  return { name: dbName, description: dbDesc };
}

export function getLocalizedProductText<
  T extends {
    slug: string;
    name: string;
    name_en?: string;
    short_description: string;
    short_description_en?: string;
    full_description: string;
    full_description_en?: string;
    dimensions: string;
    dimensions_en?: string;
    materials: string;
    materials_en?: string;
    care_info: string;
    care_info_en?: string;
    specifications?: Array<{ label: string; value: string }>;
    tags?: string[];
    variants?: Array<{
      id?: number;
      product_id?: number;
      name: string;
      option_value: string;
      price_delta: number;
      stock_quantity: number;
      sku_suffix: string;
    }>;
  },
>(product: T, lang: Lang): T {
  const en = SEEDED_EN_PRODUCTS[product.slug];
  const ar = SEEDED_AR_PRODUCTS[product.slug];

  if (lang === 'en') {
    const localizedVariants =
      en?.variantMap && product.variants
        ? product.variants.map((v) => {
            const enVar = en.variantMap?.[v.sku_suffix];
            const arVar = ar?.variantMap?.[v.sku_suffix];
            if (!enVar || !arVar) return v;
            return {
              ...v,
              name: v.name === arVar.name ? enVar.name : v.name,
              option_value: v.option_value === arVar.option_value ? enVar.option_value : v.option_value,
            };
          })
        : product.variants;

    return {
      ...product,
      name: product.name_en?.trim() || (en && ar && product.name === ar.name ? en.name : product.name),
      short_description:
        product.short_description_en?.trim() ||
        (en && ar && product.short_description === ar.short_description
          ? en.short_description
          : product.short_description),
      full_description:
        product.full_description_en?.trim() ||
        (en && ar && product.full_description === ar.full_description
          ? en.full_description
          : product.full_description),
      dimensions:
        product.dimensions_en?.trim() ||
        (en && ar && product.dimensions === ar.dimensions ? en.dimensions : product.dimensions),
      materials:
        product.materials_en?.trim() ||
        (en && ar && product.materials === ar.materials ? en.materials : product.materials),
      care_info:
        product.care_info_en?.trim() ||
        (en && ar && product.care_info === ar.care_info ? en.care_info : product.care_info),
      specifications:
        en?.specifications &&
        ar?.specifications &&
        JSON.stringify(product.specifications) === JSON.stringify(ar.specifications)
          ? en.specifications
          : product.specifications,
      tags:
        en?.tags && ar?.tags && JSON.stringify(product.tags) === JSON.stringify(ar.tags)
          ? en.tags
          : product.tags,
      variants: localizedVariants,
    };
  }

  // Arabic mode: also support bidirectional localization for items stored in English (e.g., Safi)
  if (lang === 'ar' && ar && en) {
    const localizedVariants =
      ar.variantMap && product.variants
        ? product.variants.map((v) => {
            const arVar = ar.variantMap?.[v.sku_suffix];
            const enVar = en.variantMap?.[v.sku_suffix];
            if (!arVar || !enVar) return v;
            return {
              ...v,
              name: v.name === enVar.name ? arVar.name : v.name,
              option_value: v.option_value === enVar.option_value ? arVar.option_value : v.option_value,
            };
          })
        : product.variants;

    return {
      ...product,
      name: product.name === en.name ? ar.name : product.name,
      short_description:
        product.short_description === en.short_description ? ar.short_description : product.short_description,
      full_description:
        product.full_description === en.full_description ? ar.full_description : product.full_description,
      dimensions: product.dimensions === en.dimensions ? ar.dimensions : product.dimensions,
      materials: product.materials === en.materials ? ar.materials : product.materials,
      care_info: product.care_info === en.care_info ? ar.care_info : product.care_info,
      specifications:
        ar.specifications &&
        en.specifications &&
        JSON.stringify(product.specifications) === JSON.stringify(en.specifications)
          ? ar.specifications
          : product.specifications,
      tags:
        ar.tags && en.tags && JSON.stringify(product.tags) === JSON.stringify(en.tags) ? ar.tags : product.tags,
      variants: localizedVariants,
    };
  }

  return product;
}

export function getLocalizedCmsPage<
  T extends {
    slug: string;
    title: string;
    title_en?: string;
    subtitle: string;
    subtitle_en?: string;
    body_markdown: string;
    body_markdown_en?: string;
  },
>(page: T, lang: Lang): T {
  const en = SEEDED_EN_CMS[page.slug];
  const ar = SEEDED_AR_CMS[page.slug];

  if (lang === 'en') {
    const bodyMatchesSeededAr = Boolean(
      ar &&
        (page.body_markdown === ar.body_markdown ||
          (page.slug === 'terms-conditions' &&
            page.body_markdown.includes('جميع الأسعار بالجنيه المصري')))
    );
    return {
      ...page,
      title: page.title_en?.trim() || (en && ar && page.title === ar.title ? en.title : page.title),
      subtitle: page.subtitle_en?.trim() || (en && ar && page.subtitle === ar.subtitle ? en.subtitle : page.subtitle),
      body_markdown:
        page.body_markdown_en?.trim() || (en && bodyMatchesSeededAr ? en.body_markdown : page.body_markdown),
    };
  }

  if (lang === 'ar' && ar && en) {
    return {
      ...page,
      title: page.title === en.title ? ar.title : page.title,
      subtitle: page.subtitle === en.subtitle ? ar.subtitle : page.subtitle,
      body_markdown: page.body_markdown === en.body_markdown ? ar.body_markdown : page.body_markdown,
    };
  }

  return page;
}

/**
 * Localizes seeded Arabic store settings strings (delivery estimate, tagline, description)
 * cleanly when viewing the storefront in English, without altering custom admin edits.
 */
export function getLocalizedStoreSettingText(
  field: 'tagline' | 'description' | 'deliveryEstimate',
  rawValue: string | null | undefined,
  lang: Lang
): string {
  const val = String(rawValue || '').trim();
  if (!val) return '';
  if (lang === 'ar') return val;

  if (field === 'deliveryEstimate' && /[\u0600-\u06FF]/.test(val)) {
    if (val.includes('8') && val.includes('10')) {
      return 'Made to order and shipped via Bosta within 8 to 10 business days';
    }
    return 'Made to order — delivered across Egypt in 8–10 business days';
  }
  if (field === 'tagline' && /[\u0600-\u06FF]/.test(val)) {
    return 'Toys & Games — Talking Figurines & 3D Keychains';
  }
  if (field === 'description' && /[\u0600-\u06FF]/.test(val)) {
    return '2b SAYS Studio crafts hand-painted Egyptian talking figurines and 3D keychains, made to order across Egypt.';
  }
  return val;
}

/**
 * Checks whether a DB entity already has a ready English translation
 * (either via explicit *_en DB field, seeded catalog mapping, or English primary text).
 */
export function hasEnglishTranslation(
  kind: 'product' | 'category' | 'cms' | 'section',
  entity: {
    slug?: string;
    section_key?: string;
    name?: string;
    name_en?: string;
    title?: string;
    title_en?: string;
  }
): boolean {
  if (kind === 'product') {
    if (entity.name_en?.trim()) return true;
    if (entity.slug && SEEDED_EN_PRODUCTS[entity.slug]) return true;
    return Boolean(entity.name && !/[\u0600-\u06FF]/.test(entity.name));
  }
  if (kind === 'category') {
    if (entity.name_en?.trim()) return true;
    if (entity.slug && SEEDED_EN_CATEGORIES[entity.slug]) return true;
    return Boolean(entity.name && !/[\u0600-\u06FF]/.test(entity.name));
  }
  if (kind === 'cms') {
    if (entity.title_en?.trim()) return true;
    if (entity.slug && SEEDED_EN_CMS[entity.slug]) return true;
    return Boolean(entity.title && !/[\u0600-\u06FF]/.test(entity.title));
  }
  if (entity.title_en?.trim()) return true;
  if (entity.section_key && SEEDED_EN_SECTIONS[entity.section_key]) return true;
  return Boolean(entity.title && !/[\u0600-\u06FF]/.test(entity.title));
}

const GOVERNORATE_LABELS: Record<string, { ar: string; en: string }> = {
  Cairo: { ar: 'القاهرة', en: 'Cairo' },
  Giza: { ar: 'الجيزة', en: 'Giza' },
  Alexandria: { ar: 'الإسكندرية', en: 'Alexandria' },
  Qalyubia: { ar: 'القليوبية', en: 'Qalyubia' },
  Sharqia: { ar: 'الشرقية', en: 'Sharqia' },
  Dakahlia: { ar: 'الدقهلية', en: 'Dakahlia' },
  Gharbia: { ar: 'الغربية', en: 'Gharbia' },
  Monufia: { ar: 'المنوفية', en: 'Monufia' },
  Beheira: { ar: 'البحيرة', en: 'Beheira' },
  'Kafr El Sheikh': { ar: 'كفر الشيخ', en: 'Kafr El Sheikh' },
  Damietta: { ar: 'دمياط', en: 'Damietta' },
  'Port Said': { ar: 'بورسعيد', en: 'Port Said' },
  Suez: { ar: 'السويس', en: 'Suez' },
  Ismailia: { ar: 'الإسماعيلية', en: 'Ismailia' },
  Fayoum: { ar: 'الفيوم', en: 'Fayoum' },
  'Beni Suef': { ar: 'بني سويف', en: 'Beni Suef' },
  Minya: { ar: 'المنيا', en: 'Minya' },
  Assiut: { ar: 'أسيوط', en: 'Assiut' },
  Sohag: { ar: 'سوهاج', en: 'Sohag' },
  Qena: { ar: 'قنا', en: 'Qena' },
  Luxor: { ar: 'الأقصر', en: 'Luxor' },
  Aswan: { ar: 'أسوان', en: 'Aswan' },
  'Red Sea': { ar: 'البحر الأحمر', en: 'Red Sea' },
  Matrouh: { ar: 'مطروح', en: 'Matrouh' },
  'South Sinai': { ar: 'جنوب سيناء', en: 'South Sinai' },
  'North Sinai': { ar: 'شمال سيناء', en: 'North Sinai' },
  'New Valley': { ar: 'الوادي الجديد', en: 'New Valley' },
  Delta: { ar: 'الدلتا', en: 'Delta' },
  'Upper Egypt': { ar: 'الصعيد', en: 'Upper Egypt' },
  Other: { ar: 'أخرى', en: 'Other' },
};

const ORDER_STATUS_LABELS: Record<string, { ar: string; en: string }> = {
  new: { ar: 'طلب جديد', en: 'New Order' },
  pending_payment: { ar: 'في انتظار التأكيد / الدفع', en: 'Pending Payment' },
  payment_pending_verification: { ar: 'بانتظار مراجعة الدفع', en: 'Payment Under Review' },
  paid: { ar: 'تم تأكيد الدفع', en: 'Paid' },
  processing: { ar: 'قيد التجهيز والتصنيع', en: 'Processing' },
  ready_for_shipping: { ar: 'جاهز للشحن', en: 'Ready for Shipping' },
  shipped: { ar: 'تم الشحن', en: 'Shipped' },
  out_for_delivery: { ar: 'في طريقه للتسليم', en: 'Out for Delivery' },
  delivered: { ar: 'تم التسليم', en: 'Delivered' },
  cancelled: { ar: 'ملغي', en: 'Cancelled' },
  refunded: { ar: 'مسترجع', en: 'Refunded' },
};

const PAYMENT_STATUS_LABELS: Record<string, { ar: string; en: string }> = {
  pending: { ar: 'بانتظار الدفع', en: 'Pending' },
  pending_verification: { ar: 'قيد المراجعة', en: 'Pending Verification' },
  paid: { ar: 'مدفوع', en: 'Paid' },
  rejected: { ar: 'مرفوض', en: 'Rejected' },
  refunded: { ar: 'مسترجع', en: 'Refunded' },
};

export function getGovernorateLabel(gov: string | null | undefined, lang: Lang): string {
  const key = String(gov || '').trim();
  if (!key) return '';
  const exact = GOVERNORATE_LABELS[key];
  if (exact) return exact[lang];
  const ci = Object.entries(GOVERNORATE_LABELS).find(([k, v]) => k.toLowerCase() === key.toLowerCase() || v.ar === key);
  return ci ? ci[1][lang] : key;
}

export function getOrderStatusLabel(status: string | null | undefined, lang: Lang): string {
  const key = String(status || '').trim();
  if (!key) return '';
  return ORDER_STATUS_LABELS[key]?.[lang] || key;
}

export function getPaymentStatusLabel(status: string | null | undefined, lang: Lang): string {
  const key = String(status || '').trim();
  if (!key) return '';
  return PAYMENT_STATUS_LABELS[key]?.[lang] || key;
}

