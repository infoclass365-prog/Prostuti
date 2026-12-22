// Official Full-Length Exam Blueprints
const EXAM_BLUEPRINTS = [
  {
    id: "wbpsc-clerkship",
    name: "WBPSC Clerkship (Part I)",
    exam: "WBPSC",
    totalQuestions: 100,
    durationMin: 90,
    marksPerQ: 1,
    negativeMark: 0.25,
    sections: [
      { name: "General Studies", count: 40 },
      { name: "English", count: 30 },
      { name: "Arithmetic", count: 30 }
    ]
  },
  {
    id: "wbcs-prelims",
    name: "WBCS Prelims",
    exam: "WBPSC",
    totalQuestions: 200,
    durationMin: 150,
    marksPerQ: 1,
    negativeMark: 0.25,
    sections: [
      { name: "English Composition", count: 25 },
      { name: "General Science", count: 25 },
      { name: "Current Affairs", count: 25 },
      { name: "History of India", count: 25 },
      { name: "Geography & WB", count: 25 },
      { name: "Polity & Economy", count: 25 },
      { name: "Indian National Movement", count: 25 },
      { name: "General Mental Ability", count: 25 }
    ]
  },
  {
    id: "ssc-cgl-t1",
    name: "SSC CGL (Tier 1)",
    exam: "SSC",
    totalQuestions: 100,
    durationMin: 60,
    marksPerQ: 2,
    negativeMark: 0.5,
    sections: [
      { name: "General Intelligence & Reasoning", count: 25 },
      { name: "General Awareness", count: 25 },
      { name: "Quantitative Aptitude", count: 25 },
      { name: "English Comprehension", count: 25 }
    ]
  },
  {
    id: "rrb-ntpc-cbt1",
    name: "RRB NTPC (CBT 1)",
    exam: "Rail",
    totalQuestions: 100,
    durationMin: 90,
    marksPerQ: 1,
    negativeMark: 0.33,
    sections: [
      { name: "General Awareness", count: 40 },
      { name: "Mathematics", count: 30 },
      { name: "General Intelligence & Reasoning", count: 30 }
    ]
  },
  {
    id: "wb-primary-tet",
    name: "WB Primary TET",
    exam: "WB TET",
    totalQuestions: 150,
    durationMin: 150,
    marksPerQ: 1,
    negativeMark: 0,
    sections: [
      { name: "Child Development & Pedagogy", count: 30 },
      { name: "Bengali (Language I)", count: 30 },
      { name: "English (Language II)", count: 30 },
      { name: "Mathematics", count: 30 },
      { name: "Environmental Studies", count: 30 }
    ]
  }
];

// Sample Daily Subject-Wise Bilingual Sets
const DAILY_SETS = [
  {
    id: "daily-history-01",
    type: "daily",
    date: "2026-12-22",
    exam: "WBPSC / SSC",
    subject: "History & Indian National Movement",
    title: "Daily History & INM Practice Set #1",
    durationMin: 10,
    marksPerQ: 1,
    negativeMark: 0.25,
    questions: [
      {
        section: "History & INM",
        q_en: "Who founded the 'Atmiya Sabha' in Calcutta in 1815?",
        q_bn: "১৮১৫ সালে কলকাতায় 'আত্মীয় সভা' কে প্রতিষ্ঠা করেন?",
        options_en: ["Ishwar Chandra Vidyasagar", "Raja Ram Mohan Roy", "Debendranath Tagore", "Keshab Chandra Sen"],
        options_bn: ["ঈশ্বরচন্দ্র বিদ্যাসাগর", "রাজা রামমোহন রায়", "দেবেন্দ্রনাথ ঠাকুর", "কেশবচন্দ্র সেন"],
        answer: 1,
        exp_en: "Raja Ram Mohan Roy founded the Atmiya Sabha in 1815 to campaign against idolatry, caste rigidities, and social evils.",
        exp_bn: "রাজা রামমোহন রায় ১৮১৫ সালে মূর্তিপূজা, জাতিভেদ এবং সামাজিক কুপ্রথার বিরুদ্ধে প্রচারের জন্য আত্মীয় সভা প্রতিষ্ঠা করেন।"
      },
      {
        section: "History & INM",
        q_en: "In which session of the Indian National Congress was 'Purna Swaraj' declared as the ultimate goal?",
        q_bn: "ভারতীয় জাতীয় কংগ্রেসের কোন অধিবেশনে 'পূর্ণ স্বরাজ'-কে চূড়ান্ত লক্ষ্য হিসেবে ঘোষণা করা হয়?",
        options_en: ["Calcutta Session, 1928", "Lahore Session, 1929", "Karachi Session, 1931", "Lucknow Session, 1916"],
        options_bn: ["কলকাতা অধিবেশন, ১৯২৮", "লাহোর অধিবেশন, ১৯২৯", "করাচি অধিবেশন, ১৯৩১", "লখনউ অধিবেশন, ১৯১৬"],
        answer: 1,
        exp_en: "Under the presidency of Jawaharlal Nehru, the Lahore Session (December 1929) passed the Purna Swaraj resolution.",
        exp_bn: "জওহরলাল নেহরুর সভাপতিত্বে ১৯২৯ সালের ডিসেম্বর মাসে লাহোর অধিবেশনে পূর্ণ স্বরাজ প্রস্তাব গৃহীত হয়।"
      },
      {
        section: "History & INM",
        q_en: "The Battle of Buxar was fought in which year?",
        q_bn: "বক্সারের যুদ্ধ কোন সালে সংঘটিত হয়েছিল?",
        options_en: ["1757", "1761", "1764", "1765"],
        options_bn: ["১৭৫৭", "১৭৬১", "১৭৬৪", "১৭৬৫"],
        answer: 2,
        exp_en: "The Battle of Buxar was fought on 22 October 1764 between the British East India Company (Hector Munro) and the combined armies of Mir Qasim, Shuja-ud-Daula, and Shah Alam II.",
        exp_bn: "১৭৬৪ সালের ২২ অক্টোবর ব্রিটিশ ইস্ট ইন্ডিয়া কোম্পানি (হেক্টর মুনরো) এবং মীর কাশিম, সুজা-উদ-দৌলা ও দ্বিতীয় শাহ আলমের যৌথ বাহিনীর মধ্যে বক্সারের যুদ্ধ হয়।"
      }
    ]
  },
  {
    id: "daily-science-01",
    type: "daily",
    date: "2026-12-22",
    exam: "Rail / SSC / PSC",
    subject: "General Science",
    title: "Daily General Science Set #1",
    durationMin: 10,
    marksPerQ: 1,
    negativeMark: 0.33,
    questions: [
      {
        section: "General Science",
        q_en: "Which vitamin is essential for blood clotting in the human body?",
        q_bn: "মানবদেহে রক্ত তঞ্চনের (Blood Clotting) জন্য কোন ভিটামিন অপরিহার্য?",
        options_en: ["Vitamin A", "Vitamin C", "Vitamin D", "Vitamin K"],
        options_bn: ["ভিটামিন এ", "ভিটামিন সি", "ভিটামিন ডি", "ভিটামিন কে"],
        answer: 3,
        exp_en: "Vitamin K (Phylloquinone) helps synthesize prothrombin, a protein necessary for blood clotting.",
        exp_bn: "ভিটামিন কে (ফাইলোকুইনোন) প্রোথ্রম্বিন তৈরিতে সাহায্য করে, যা রক্ত জমাট বাঁধার জন্য প্রয়োজনীয়।"
      },
      {
        section: "General Science",
        q_en: "What is the SI unit of electrical resistance?",
        q_bn: "বৈদ্যুতিক রোধের (Electrical Resistance) এস.আই (SI) একক কী?",
        options_en: ["Volt", "Ampere", "Ohm", "Watt"],
        options_bn: ["ভোল্ট", "অ্যাম্পিয়ার", "ওহম", "ওয়াট"],
        answer: 2,
        exp_en: "Electrical resistance is measured in Ohms (Ω), named after German physicist Georg Simon Ohm.",
        exp_bn: "বৈদ্যুতিক রোধের এস.আই একক হলো ওহম (Ω), যা জার্মান পদার্থবিদ জর্জ সাইমন ওহমের নামানুসারে রাখা হয়েছে।"
      },
      {
        section: "General Science",
        q_en: "Which organelle is known as the 'Powerhouse of the Cell'?",
        q_bn: "কোন কোষীয় অঙ্গাণুকে 'কোষের শক্তিঘর' বলা হয়?",
        options_en: ["Ribosome", "Mitochondria", "Golgi Apparatus", "Lysosome"],
        options_bn: ["রাইবোজোম", "মাইটোকন্ড্রিয়া", "গলগি বডি", "লাইসোজোম"],
        answer: 1,
        exp_en: "Mitochondria generate most of the cell's supply of adenosine triphosphate (ATP), used as a source of chemical energy.",
        exp_bn: "মাইটোকন্ড্রিয়া কোষের অধিকাংশ এটিপি (ATP) উৎপন্ন করে, যা রাসায়নিক শক্তির উৎস হিসেবে ব্যবহৃত হয়।"
      }
    ]
  },
  {
    id: "daily-polity-01",
    type: "daily",
    date: "2026-12-22",
    exam: "WBCS / SSC",
    subject: "Indian Polity & GK",
    title: "Daily Indian Polity & Constitution Set #1",
    durationMin: 10,
    marksPerQ: 1,
    negativeMark: 0.25,
    questions: [
      {
        section: "Polity & GK",
        q_en: "Which Article of the Indian Constitution abolishes Untouchability?",
        q_bn: "ভারতীয় সংবিধানের কোন অনুচ্ছেদে অস্পৃশ্যতা নিষিদ্ধ করা হয়েছে?",
        options_en: ["Article 14", "Article 15", "Article 17", "Article 19"],
        options_bn: ["অনুচ্ছেদ ১৪", "অনুচ্ছেদ ১৫", "অনুচ্ছেদ ১৭", "অনুচ্ছেদ ১৯"],
        answer: 2,
        exp_en: "Article 17 under Fundamental Rights abolishes 'Untouchability' and forbids its practice in any form.",
        exp_bn: "মৌলিক অধিকারের অন্তর্গত ১৭ নম্বর অনুচ্ছেদে অস্পৃশ্যতা বিলুপ্ত এবং এর যেকোনো রূপে অনুশীলন নিষিদ্ধ করা হয়েছে।"
      },
      {
        section: "Polity & GK",
        q_en: "Who is the ex-officio Chairman of the Rajya Sabha?",
        q_bn: "রাজ্যসভার পদাধিকারবলে চেয়ারম্যান (Ex-officio Chairman) কে হন?",
        options_en: ["President of India", "Vice-President of India", "Prime Minister", "Speaker of Lok Sabha"],
        options_bn: ["ভারতের রাষ্ট্রপতি", "ভারতের উপরাষ্ট্রপতি", "প্রধানমন্ত্রী", "লোকসভার অধ্যক্ষ"],
        answer: 1,
        exp_en: "According to Article 64 of the Constitution, the Vice-President of India is the ex-officio Chairman of the Council of States (Rajya Sabha).",
        exp_bn: "সংবিধানের ৬৪ নম্বর অনুচ্ছেদ অনুযায়ী ভারতের উপরাষ্ট্রপতি পদাধিকারবলে রাজ্যসভার চেয়ারম্যান হন।"
      }
    ]
  }
];

// Sample Previous Year Question Papers (PYQ) with Solutions
const PYQ_SETS = [
  {
    id: "pyq-wbpsc-clerkship-2024",
    type: "pyq",
    year: 2024,
    exam: "WBPSC",
    subject: "Clerkship Previous Year",
    title: "WBPSC Clerkship PYQ Solved Paper (Sample)",
    durationMin: 15,
    marksPerQ: 1,
    negativeMark: 0.25,
    questions: [
      {
        section: "General Studies",
        q_en: "Where is the headquarters of the International Court of Justice (ICJ) located?",
        q_bn: "আন্তর্জাতিক বিচারালয়ের (ICJ) সদর দপ্তর কোথায় অবস্থিত?",
        options_en: ["Geneva", "New York", "The Hague", "Vienna"],
        options_bn: ["জেনেভা", "নিউ ইয়র্ক", "দ্য হেগ", "ভিয়েনা"],
        answer: 2,
        exp_en: "The ICJ is located at the Peace Palace in The Hague, Netherlands.",
        exp_bn: "আন্তর্জাতিক বিচারালয় (ICJ) নেদারল্যান্ডসের দ্য হেগ শহরের পিস প্যালেসে অবস্থিত।"
      },
      {
        section: "Arithmetic",
        q_en: "If 20% of a number is 45, what is 60% of that same number?",
        q_bn: "কোনো সংখ্যার ২০% যদি ৪৫ হয়, তবে সেই সংখ্যার ৬০% কত হবে?",
        options_en: ["90", "120", "135", "150"],
        options_bn: ["৯০", "১২০", "১৩৫", "১৫০"],
        answer: 2,
        exp_en: "Since 60% is 3 times 20%, the value is 45 × 3 = 135.",
        exp_bn: "যেহেতু ৬০% হলো ২০%-এর ৩ গুণ, তাই নির্ণেয় মান = ৪৫ × ৩ = ১৩৫।"
      },
      {
        section: "English",
        q_en: "Choose the correct synonym of the word 'Benevolent':",
        q_bn: "'Benevolent' শব্দটির সঠিক সমার্থক শব্দ (Synonym) কোনটি?",
        options_en: ["Cruel", "Kind", "Greedy", "Hostile"],
        options_bn: ["Cruel", "Kind", "Greedy", "Hostile"],
        answer: 1,
        exp_en: "'Benevolent' means well-meaning and kindly, so 'Kind' is the correct synonym.",
        exp_bn: "'Benevolent' শব্দের অর্থ পরোপকারী বা দয়ালু, তাই এর সঠিক সমার্থক শব্দ হলো 'Kind'।"
      }
    ]
  },
  {
    id: "pyq-wbtet-2023",
    type: "pyq",
    year: 2023,
    exam: "WB TET",
    subject: "Primary TET Previous Year",
    title: "WB Primary TET PYQ Solved Paper (Sample)",
    durationMin: 15,
    marksPerQ: 1,
    negativeMark: 0,
    questions: [
      {
        section: "Child Development & Pedagogy",
        q_en: "According to Jean Piaget, the 'Concrete Operational Stage' spans which age group?",
        q_bn: "জ্যাঁ পিয়াজেঁর মতে 'মূর্ত সক্রিয়তার স্তর' (Concrete Operational Stage) কোন বয়সের সীমা নির্দেশ করে?",
        options_en: ["0 to 2 years", "2 to 7 years", "7 to 11 years", "11 years and above"],
        options_bn: ["০ থেকে ২ বছর", "২ থেকে ৭ বছর", "৭ থেকে ১১ বছর", "১১ বছর ও তার বেশি"],
        answer: 2,
        exp_en: "Piaget's Concrete Operational Stage occurs between 7 and 11 years, when children develop logical thinking about concrete events.",
        exp_bn: "পিয়াজেঁর মতে ৭ থেকে ১১ বছর বয়স হলো মূর্ত সক্রিয়তার স্তর, যখন শিশুরা মূর্ত বিষয়ে যুক্তিপূর্ণ চিন্তা করতে শেখে।"
      },
      {
        section: "Environmental Studies",
        q_en: "Which gas is primarily responsible for the depletion of the Ozone layer?",
        q_bn: "ওজোন স্তর ক্ষয়ের জন্য প্রধানত কোন গ্যাস দায়ী?",
        options_en: ["Nitrogen", "Chlorofluorocarbons (CFCs)", "Oxygen", "Argon"],
        options_bn: ["নাইট্রোজেন", "ক্লোরোফ্লুরোকার্বন (CFC)", "অক্সিজেন", "আর্গন"],
        answer: 1,
        exp_en: "Chlorofluorocarbons (CFCs) release chlorine atoms in the stratosphere that break down ozone molecules.",
        exp_bn: "ক্লোরোফ্লুরোকার্বন (CFC) স্ট্র্যাটোস্ফিয়ারে ক্লোরিন পরমাণু নির্গত করে যা ওজোন অণুকে ভেঙে দেয়।"
      }
    ]
  }
];
