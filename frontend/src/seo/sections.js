// The site's main sections as pages of their own (/about, /benefits, /process, /science, /contact), so search engines
// can show them as sitelinks under a "TranzLife" search and AI assistants can quote and link each one. The home page
// keeps the same sections as scroll anchors (#benefits, …); these pages carry the same facts as plain server-built text.
// Pure data, no browser or Node calls: Next.js (pages.js, app/(pages)/*) and the backend (sitemap, llms.txt) share it.
// Wording rule (as everywhere on the site): wellness "supports / designed for", never treats, cures or prevents.

const SECTION_PAGES = [
  {
    key: 'about',
    path: '/about',
    label: 'About',
    title: 'About TranzLife Biosciences: Ayurveda Meets Science',
    description: 'TranzLife Biosciences is a Chennai-based wellness company making plant-based products rooted in Ayurveda '
      + 'and backed by science. Our story, promise, certifications and R&D pipeline.',
    h1: 'About TranzLife Biosciences',
    lead: 'Innovating life beyond limits: plant-based wellness rooted in Ayurveda and made with modern science, from Chennai to homes across India.',
    llm: 'who we are, our promise, certifications (FSSAI, MSME Udyam, DPIIT Startup India) and the R&D pipeline',
    faqs: [
      ['What is TranzLife Biosciences?', 'TranzLife Biosciences (TRANZ LIFE BIO SCIENCES PVT LTD) is an Indian wellness company based in Chennai, Tamil Nadu. It makes plant-based wellness products rooted in Ayurveda and backed by science, and sells them online across India at tranzlife.in.'],
      ['Where is TranzLife based?', 'TranzLife Biosciences is based in Egmore, Chennai, Tamil Nadu, India, and delivers across India.'],
      ['Are TranzLife products medicines?', 'No. TranzLife products are plant-based wellness products. They are not intended to diagnose, treat, cure or prevent any disease.']
    ]
  },
  {
    key: 'benefits',
    path: '/benefits',
    label: 'Benefits',
    title: 'Benefits of TranzLife Products: What Goes In & Why',
    description: 'What each TranzLife product is designed to support, and exactly what goes into it: Lung Booster gummies, '
      + 'BreatheFree inhaler, CycleRelief and Reviva roll-ons, Liver Booster and Energy Booster.',
    h1: 'Benefits: what each product is for, and what goes in',
    lead: 'Six plant-based products, each with one clear job. Here is what every TranzLife product is designed to support and the botanicals inside it.',
    llm: 'what each product is designed to support and its full ingredient list',
    faqs: [
      ['Which TranzLife product is for respiratory wellness?', 'TranzLife Lung Booster (PulmoClear) Gummies combine Tulsi, Vasaka, dry ginger, long pepper and other Ayurvedic botanicals with Vitamin C, D3 and Zinc, designed to support respiratory wellness. The BreatheFree Aromatherapy Inhaler offers a refreshing breath of six essential oils.'],
      ['Which TranzLife product helps someone trying to quit smoking?', 'The BreatheFree Aromatherapy Inhaler is a pocket inhaler with six essential oils, designed to help manage cravings and stress with a slow, refreshing breath. It is non-addictive and a wellness product, not a medicine.'],
      ['Is there a TranzLife product for period comfort?', 'Yes. The CycleRelief Roll-On is a plant-based roll-on with wintergreen, peppermint, ginger, lavender and eucalyptus oils, for a soothing self-care routine during your cycle.']
    ]
  },
  {
    key: 'process',
    path: '/process',
    label: 'Process',
    title: 'Our Process: Seed to Shelf | TranzLife Biosciences',
    description: 'How TranzLife makes its products in six stages: ethical sourcing, gentle extraction, formulation, batch '
      + 'testing, stability and sensory checks, then sealed, batch-coded and shipped.',
    h1: 'Our process: seed to shelf',
    lead: 'Every TranzLife product follows the same six stages, from a traceable farm lot to a sealed, batch-coded pack at your door.',
    llm: 'how products are made: sourcing, extraction, formulation, batch testing, stability, packing',
    faqs: [
      ['How are TranzLife products made?', 'In six stages: ethical sourcing from partner farms, gentle low-temperature extraction, formulation at measured doses, batch testing (actives, heavy metals, microbial safety), stability and sensory checks, and finally sealing, batch-coding and shipping.'],
      ['Is every TranzLife batch tested?', 'Yes. Each batch is checked for active content, heavy metals and microbial safety before it moves to the next stage.']
    ]
  },
  {
    key: 'science',
    path: '/science',
    label: 'Science',
    title: 'The Science: Botanicals Behind TranzLife Products',
    description: 'The botanicals behind TranzLife: peppermint, tulsi, eucalyptus, lavender, bhumyamalaki, turmeric, ginger '
      + 'and amla. Their key compounds and which products use them.',
    h1: 'The science behind our products',
    lead: 'Ayurveda gives us the plants; science tells us what is in them. These are the key botanicals in TranzLife products and the compounds they are known for.',
    llm: 'the key botanicals (peppermint, tulsi, eucalyptus, lavender, bhumyamalaki, turmeric, ginger, amla), their compounds and products',
    faqs: [
      ['Which herbs does TranzLife use?', 'Key botanicals include peppermint, tulsi (holy basil), eucalyptus, lavender, bhumyamalaki, turmeric, ginger and amla, alongside others such as vasaka, long pepper, kalmegh and kutki.'],
      ['Are TranzLife products Ayurvedic?', 'TranzLife products are plant-based and rooted in Ayurvedic botanicals. The Liver Booster is a 100% Ayurvedic polyherbal liquid; the gummies combine Ayurvedic herbs with vitamins and zinc.']
    ]
  },
  {
    key: 'contact',
    path: '/contact',
    label: 'Contact',
    title: 'Contact TranzLife Biosciences | Chennai, India',
    description: 'Contact TranzLife Biosciences: email info@tranzlife.in, phone or WhatsApp +91 91503 94443, or write to us '
      + 'in Egmore, Chennai. Product questions, retail, corporate wellness and press.',
    h1: 'Contact TranzLife',
    lead: 'Product questions, orders, retail and distribution, corporate wellness or press: we reply on working days.',
    llm: 'email, phone/WhatsApp, address and the enquiry form',
    faqs: [
      ['How do I contact TranzLife?', 'Email info@tranzlife.in, call or WhatsApp +91 91503 94443, or use the form on tranzlife.in/contact.'],
      ['Does TranzLife deliver across India?', 'Yes. TranzLife sells through its website and delivers across India. See the shipping policy at tranzlife.in/policies#shipping.']
    ]
  }
];

const sectionPage = key => SECTION_PAGES.find(p => p.key === key) || null;

export { SECTION_PAGES, sectionPage };
