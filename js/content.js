// Single source of truth for the 3D hall, the classic page and the CV.
export const person = {
  name: "Max Monaghan",
  tagline: "AI systems builder · data centre infrastructure · finance",
  location: "London, UK",
  email: "maxmf2018@gmail.com",
  linkedin: "https://www.linkedin.com/in/maxmonaghan/",
  github: "https://github.com/Maxs-ToolBox",
  intro:
    "I build AI systems and internal software, grounded in finance and data centre infrastructure. " +
    "I'm most interested in where AI meets the physical world: compute, power and the infrastructure behind them.",
};

export const sections = [
  {
    id: "tvg",
    kicker: "Now · Feb 2026 – present",
    title: "The Venture Group",
    role: "Operations & Systems Associate",
    lede: "Joined as the firm's first technical hire and built its internal systems from the ground up.",
    bullets: [
      "Designed and built TVG's operations platform: project economics, revenue recognition, client profitability, timesheets and meetings",
      "Built an MCP server that gives LLM agents access to platform data, so the team can query and act on it in natural language",
      "Connected the platform to Xero with pipelines that turn timesheet and revenue data into accounting journals",
      "Use LLM agents to automate recurring work across finance, operations and research",
      "Lead the firm's ISO 27001-aligned data security programme",
      "Run finance end to end and negotiate client engagement agreements",
    ],
  },
  {
    id: "fide",
    kicker: "Mar – Sep 2025",
    title: "Fide Partners",
    role: "Associate Consultant · digital infrastructure advisory",
    lede: "Technical and commercial due diligence on data centre operators across the Americas.",
    bullets: [
      "Supported technical and commercial due diligence on an Americas-based data centre operator in a billion-dollar transaction",
      "Supported commercial due diligence on a Latin American multinational operator: revenue forecasts, pricing and market share",
      "Analysed the UK data centre market: capacity growth, trends and competitive positioning",
      "Wrote Python scripts to automate the team's data workflows",
    ],
  },
  {
    id: "titans",
    kicker: "MSc dissertation · Distinction",
    title: "Does test-time memory help an LLM optimise code?",
    role: "Qwen2.5-1.5B · Titans neural memory · LLVM IR · Alive2",
    lede: "No. Three models, the same result: 62.6% vs 62.5% vs 62.4% of 8,746 functions proven correct.",
    bullets: [
      "Fine-tuned Qwen2.5-1.5B on 79,409 LLVM IR optimisation pairs, with and without a Titans memory",
      "Implemented the memory so it keeps learning during generation, inside Hugging Face generate()",
      "Verified every output formally with Alive2 and compared models with paired McNemar tests",
      "Caught a silent bf16 bug where the memory never trained; the fp32 fix was the biggest effect in the study",
    ],
    image: "assets/titans.jpg",
    link: "https://github.com/Maxs-ToolBox/titans-compiler-memory",
  },
  {
    id: "search",
    kicker: "Information Retrieval · group project",
    title: "A search engine from scratch",
    role: "BM25F · query expansion · cross-encoder reranking",
    lede: "Full-text retrieval over the TREC Disk 4 & 5 news collections. I built most of the system.",
    bullets: [
      "Positional field index across titles and bodies, with stemming and stopword removal",
      "BM25F with phrase and proximity bonuses, and WordNet expansion controlled for topic drift",
      "Neural reranking of the top 50 results with an MS MARCO MiniLM cross-encoder",
      "Six ranking variants compared step by step, with a Streamlit app and a CLI",
    ],
    image: "assets/search.jpg",
    link: "https://github.com/Maxs-ToolBox/Search-Engine-BM25-expanded",
  },
  {
    id: "hum",
    kicker: "Machine Learning · mini-project",
    title: "Which song is this?",
    role: "Audio features · PCA · RBF SVM",
    lede: "Classifying hummed and whistled melodies on speakers the model never saw: 33% against 12.5% chance.",
    bullets: [
      "Fused MFCC, spectral and chroma features into a 751-dimensional vector per clip",
      "Speaker-disjoint splits and speaker-grouped cross-validation, so it recognises the tune, not the voice",
      "Cross-validation and test scores matched closely: no leakage",
    ],
    image: "assets/hum.jpg",
    link: "https://github.com/Maxs-ToolBox/hum-melody-classifier",
  },
  {
    id: "education",
    kicker: "Education",
    title: "MSc Data Science & AI",
    role: "Queen Mary University of London · Distinction · 2025–26",
    lede: "Business Management with Accounting & Finance, Nottingham Trent University · First Class · 2021–24. CFA Level I.",
    bullets: [
      "Machine Learning · Information Retrieval · Data Mining · Statistics for AI",
      "Risk & Decision-Making for Data Science & AI · Programming for AI (Python)",
      "Ethics, Regulation & Law in Digital Information Processing",
    ],
  },
  {
    id: "earlier",
    kicker: "Before that",
    title: "Earlier work",
    role: "Data, finance and building things",
    lede: "Freelance data & finance analyst for startups (2025–26) · ESG database for the Thames Tideway Tunnel (2025).",
    bullets: [
      "Co-founded an events company at university: sold out consistently, 145% return on investment",
      "Ran logistics for a full trade expo in Málaga on an internship in Barcelona",
      "English and Spanish, both native",
    ],
  },
];

export const skills = {
  "AI & engineering": ["Python", "PyTorch", "Hugging Face Transformers", "LLM fine-tuning", "AI agents & MCP", "SQL", "pandas · scikit-learn", "Bayesian networks"],
  "Infrastructure & deals": ["Data centres", "Technical & commercial due diligence", "Market analysis", "Contract negotiation"],
  "Finance": ["Financial modelling", "Forecasting", "DCF valuation", "Accounting · Xero", "CFA Level I"],
};
