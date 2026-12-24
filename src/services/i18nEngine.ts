import { useEffect, useState } from 'react';

export type AppLanguageCode = 'en' | 'hi' | 'bn' | 'ta' | 'te' | 'ur' | 'bho' | 'mr';

export const APP_LANGUAGE_STORAGE_KEY = 'asiaflix_vip_app_lang';
export const APP_LANG_UPDATED_EVENT = 'asiaflix-app-lang-updated';

export interface AppLanguageMeta {
  code: AppLanguageCode;
  nativeLabel: string;
  englishName: string;
  dir?: 'ltr' | 'rtl';
}

export const APP_LANGUAGES: AppLanguageMeta[] = [
  { code: 'en', nativeLabel: 'English', englishName: 'English' },
  { code: 'hi', nativeLabel: 'हिंदी', englishName: 'Hindi' },
  { code: 'bn', nativeLabel: 'বাংলা', englishName: 'Bengali' },
  { code: 'ta', nativeLabel: 'தமிழ்', englishName: 'Tamil' },
  { code: 'te', nativeLabel: 'తెలుగు', englishName: 'Telugu' },
  { code: 'ur', nativeLabel: 'اردو', englishName: 'Urdu', dir: 'rtl' },
  { code: 'bho', nativeLabel: 'भोजपुरी', englishName: 'Bhojpuri' },
  { code: 'mr', nativeLabel: 'मराठी', englishName: 'Marathi' },
];

export type TranslationKey =
  | 'home'
  | 'kdramas'
  | 'cdramas'
  | 'anime'
  | 'movies'
  | 'hindiDubbed'
  | 'asiaflixMusic'
  | 'myList'
  | 'surpriseMe'
  | 'appUpdate'
  | 'updated'
  | 'update'
  | 'search'
  | 'clips'
  | 'profile'
  | 'watchlist'
  | 'guide'
  | 'play'
  | 'moreInfo'
  | 'resume'
  | 'seeAll'
  | 'viewAll'
  | 'continueWatching'
  | 'top10Trending'
  | 'recommendedForYou'
  | 'hindiDubbedCollection'
  | 'ongoingDrops'
  | 'hindiFanDubbed'
  | 'originalAudio'
  | 'asianMovies'
  | 'hollyBolly'
  | 'otherSeries'
  | 'comingSoon'
  | 'completedSeries'
  | 'aboutSeries'
  | 'castAndCrew'
  | 'director'
  | 'episodes'
  | 'similarSeries'
  | 'readFullStoryline'
  | 'watched'
  | 'inWatchlist'
  | 'watchTime'
  | 'myWatchHistory'
  | 'continueWhereLeftOff'
  | 'downloads'
  | 'notifications'
  | 'continueLabel'
  | 'accountOptions'
  | 'editProfile'
  | 'accountSecurity'
  | 'language'
  | 'chooseLanguage'
  | 'helpSupport'
  | 'aboutApp'
  | 'dataSaver'
  | 'dataSaverSub'
  | 'logOut'
  | 'premiumMember'
  | 'changeCover'
  | 'installApp'
  | 'saved'
  | 'addToWatchlist'
  | 'minRemaining';

const EN_DICT: Record<TranslationKey, string> = {
  home: 'Home',
  kdramas: 'K-Dramas',
  cdramas: 'C-Dramas',
  anime: 'Anime',
  movies: 'Asian Movies',
  hindiDubbed: 'Hindi Dubbed',
  asiaflixMusic: 'Music',
  myList: 'My List',
  surpriseMe: 'Surprise Me',
  appUpdate: 'App Update',
  updated: 'Updated',
  update: 'Update',
  search: 'Search',
  clips: 'Clips',
  profile: 'Profile',
  watchlist: 'Watchlist',
  guide: 'Guide',
  play: 'Play',
  moreInfo: 'More Info',
  resume: 'Resume',
  seeAll: 'See All',
  viewAll: 'View All',
  continueWatching: 'Continue Watching',
  top10Trending: '🔥 Top 10 Trending Spotlight',
  recommendedForYou: '🎯 Recommended for You',
  hindiDubbedCollection: '🇮🇳 Hindi Dubbed Collection',
  ongoingDrops: '🆕 Ongoing Drops & Latest',
  hindiFanDubbed: '🎙️ Hindi Fan Dubbed',
  originalAudio: '🌐 Original Audio / Eng Sub',
  asianMovies: '🎬 Asian Movies',
  hollyBolly: '🍿 Hollywood & Bollywood Dubbed',
  otherSeries: '🌏 Other Series (J-Drama, T-Drama & More...)',
  comingSoon: '⏳ Coming Soon & Premieres',
  completedSeries: '🟢 Completed Full Series',
  aboutSeries: 'About This Series',
  castAndCrew: 'Cast & Crew',
  director: 'Director',
  episodes: 'Episodes',
  similarSeries: 'Similar Series',
  readFullStoryline: 'Read Full Storyline',
  watched: 'Watched',
  inWatchlist: 'In Watchlist',
  watchTime: 'Watch Time',
  myWatchHistory: 'My Watch History',
  continueWhereLeftOff: 'Continue from where you left off',
  downloads: 'Downloads',
  notifications: 'Notifications',
  continueLabel: 'Continue',
  accountOptions: 'Account Options',
  editProfile: 'Edit Profile',
  accountSecurity: 'Account Security',
  language: 'Language',
  chooseLanguage: 'Choose App Language',
  helpSupport: 'Help & Support',
  aboutApp: 'About AsiaFlix Prime',
  dataSaver: 'Smart Data Saver',
  dataSaverSub: 'Limit bitrate to 480p & pause background preload',
  logOut: 'Log Out',
  premiumMember: 'Premium Member',
  changeCover: 'Change Cover',
  installApp: 'Install App',
  saved: 'Saved',
  addToWatchlist: '+ Watchlist',
  minRemaining: 'min remaining',
};

const TRANSLATIONS: Record<AppLanguageCode, Partial<Record<TranslationKey, string>>> = {
  en: EN_DICT,
  hi: {
    home: 'होम',
    kdramas: 'के-ड्रामा',
    cdramas: 'सी-ड्रामा',
    anime: 'एनीमे',
    movies: 'एशियन मूवीज़',
    hindiDubbed: 'हिंदी डब',
    asiaflixMusic: 'म्यूज़िक',
    myList: 'मेरी लिस्ट',
    surpriseMe: 'सरप्राइज़ मी',
    appUpdate: 'ऐप अपडेट',
    updated: 'अपडेटेड',
    update: 'अपडेट',
    search: 'खोजें',
    clips: 'क्लिप्स',
    profile: 'प्रोफ़ाइल',
    watchlist: 'वॉचलिस्ट',
    guide: 'गाइड',
    play: 'चलाएं',
    moreInfo: 'अधिक जानकारी',
    resume: 'फिर से देखें',
    seeAll: 'सभी देखें',
    viewAll: 'सभी देखें',
    continueWatching: 'देखना जारी रखें',
    top10Trending: '🔥 टॉप 10 ट्रेंडिंग',
    recommendedForYou: '🎯 आपके लिए खास',
    hindiDubbedCollection: '🇮🇳 हिंदी डब कलेक्शन',
    ongoingDrops: '🆕 नए एपिसोड्स',
    hindiFanDubbed: '🎙️ हिंदी फैन डब',
    originalAudio: '🌐 ओरिजिनल / सबटाइटल',
    asianMovies: '🎬 एशियन मूवीज़',
    hollyBolly: '🍿 हॉलीवुड और बॉलीवुड',
    otherSeries: '🌏 अन्य सीरीज़',
    comingSoon: '⏳ जल्द आ रहा है',
    completedSeries: '🟢 पूरी सीरीज़',
    aboutSeries: 'सीरीज़ के बारे में',
    castAndCrew: 'कलाकार और क्रू',
    director: 'निर्देशक',
    episodes: 'एपिसोड्स',
    similarSeries: 'मिलती-जुलती सीरीज़',
    readFullStoryline: 'पूरी कहानी पढ़ें',
    watched: 'देखे गए',
    inWatchlist: 'मेरी लिस्ट में',
    watchTime: 'वॉच टाइम',
    myWatchHistory: 'मेरी वॉच हिस्ट्री',
    continueWhereLeftOff: 'जहाँ छोड़ा था वहाँ से देखें',
    downloads: 'डाउनलोड्स',
    notifications: 'नोटिफ़िकेशन',
    continueLabel: 'जारी रखें',
    accountOptions: 'अकाउंट विकल्प',
    editProfile: 'प्रोफ़ाइल बदलें',
    accountSecurity: 'अकाउंट सुरक्षा',
    language: 'भाषा',
    chooseLanguage: 'ऐप भाषा चुनें',
    helpSupport: 'सहायता केंद्र',
    aboutApp: 'AsiaFlix Prime के बारे में',
    dataSaver: 'स्मार्ट डेटा सेवर',
    dataSaverSub: '480p क्वालिटी और बैकग्राउंड डेटा बचाएं',
    logOut: 'लॉग आउट',
    premiumMember: 'प्रीमियम मेंबर',
    changeCover: 'कवर बदलें',
    installApp: 'ऐप इंस्टॉल करें',
    saved: 'सेव्ड',
    addToWatchlist: '+ वॉचलिस्ट',
    minRemaining: 'मिनट बाकी',
  },
  bn: {
    home: 'হোম',
    kdramas: 'কে-ড্রামা',
    cdramas: 'সি-ড্রামা',
    anime: 'অ্যানিমে',
    movies: 'সিনেমা',
    hindiDubbed: 'হিন্দি ডাব',
    myList: 'আমার তালিকা',
    surpriseMe: 'সারপ্রাইজ',
    appUpdate: 'অ্যাপ আপডেট',
    updated: 'আপডেটেড',
    update: 'আপডেট',
    search: 'খুঁজুন',
    clips: 'ক্লিপস',
    profile: 'প্রোফাইল',
    watchlist: 'ওয়াচলিস্ট',
    guide: 'গাইড',
    play: 'চালান',
    moreInfo: 'বিস্তারিত',
    resume: 'আবার দেখুন',
    seeAll: 'সব দেখুন',
    viewAll: 'সব দেখুন',
    continueWatching: 'দেখা চালিয়ে যান',
    top10Trending: '🔥 সেরা ১০ ট্রেন্ডিং',
    recommendedForYou: '🎯 আপনার জন্য বাছাই',
    hindiDubbedCollection: '🇮🇳 হিন্দি ডাব কালেকশন',
    ongoingDrops: '🆕 নতুন পর্বসমূহ',
    aboutSeries: 'সিরিজ সম্পর্কে',
    castAndCrew: 'অভিনয় ও কলাকুশলী',
    director: 'পরিচালক',
    episodes: 'পর্বসমূহ',
    similarSeries: 'অনুরূপ সিরিজ',
    readFullStoryline: 'সম্পূর্ণ গল্প পড়ুন',
    watched: 'দেখা হয়েছে',
    inWatchlist: 'তালিকায় আছে',
    watchTime: 'দেখার সময়',
    myWatchHistory: 'আমার দেখার ইতিহাস',
    continueWhereLeftOff: 'যেখান থেকে শেষ করেছিলেন সেখান থেকে দেখুন',
    downloads: 'ডাউনলোড',
    notifications: 'বিজ্ঞপ্তি',
    continueLabel: 'চালান',
    accountOptions: 'অ্যাকাউন্ট অপশন',
    editProfile: 'প্রোফাইল সম্পাদনা',
    accountSecurity: 'অ্যাকাউন্ট নিরাপত্তা',
    language: 'ভাষা',
    chooseLanguage: 'অ্যাপের ভাষা বেছে নিন',
    helpSupport: 'সাহায্য ও সহায়তা',
    aboutApp: 'AsiaFlix Prime সম্পর্কে',
    dataSaver: 'স্মার্ট ডেটা সেভার',
    dataSaverSub: '480p স্ট্রিমিং ও কম ডেটা খরচ',
    logOut: 'লগ আউট',
    premiumMember: 'প্রিমিয়াম মেম্বার',
    changeCover: 'কভার বদলান',
    installApp: 'অ্যাপ ইনস্টল',
  },
  ta: {
    home: 'முகப்பு',
    kdramas: 'கே-டிராமா',
    cdramas: 'சி-டிராமா',
    movies: 'திரைப்படங்கள்',
    hindiDubbed: 'ஹிந்தி டப்',
    myList: 'என் பட்டியல்',
    surpriseMe: 'சர்ப்ரைஸ்',
    appUpdate: 'ஆப் அப்டேட்',
    updated: 'புதுப்பிக்கப்பட்டது',
    update: 'அப்டேட்',
    search: 'தேடு',
    clips: 'கிளிப்ஸ்',
    profile: 'சுயவிவரம்',
    watchlist: 'பட்டியல்',
    guide: 'வழிகாட்டி',
    play: 'இயக்கு',
    moreInfo: 'மேலும் தகவல்',
    resume: 'தொடரவும்',
    seeAll: 'அனைத்தும்',
    viewAll: 'அனைத்தும்',
    continueWatching: 'தொடர்ந்து பார்க்கவும்',
    top10Trending: '🔥 டாப் 10 டிரெண்டிங்',
    recommendedForYou: '🎯 உங்களுக்கான பரிந்துரை',
    aboutSeries: 'தொடரைப் பற்றி',
    castAndCrew: 'நடிகர்கள்',
    director: 'இயக்குநர்',
    episodes: 'அத்தியாயங்கள்',
    similarSeries: 'ஒத்த தொடர்கள்',
    readFullStoryline: 'முழு கதையைப் படிக்கவும்',
    watched: 'பார்த்தவை',
    inWatchlist: 'பட்டியலில்',
    watchTime: 'பார்த்த நேரம்',
    myWatchHistory: 'என் பார்வை வரலாறு',
    continueWhereLeftOff: 'விட்ட இடத்திலிருந்து தொடரவும்',
    downloads: 'பதிவிறக்கங்கள்',
    notifications: 'அறிவிப்புகள்',
    continueLabel: 'தொடரவும்',
    accountOptions: 'கணக்கு விருப்பங்கள்',
    editProfile: 'சுயவிவரம் திருத்து',
    accountSecurity: 'பாதுகாப்பு',
    language: 'மொழி',
    chooseLanguage: 'மொழியைத் தேர்ந்தெடுக்கவும்',
    helpSupport: 'உதவி மையம்',
    aboutApp: 'AsiaFlix Prime பற்றி',
    dataSaver: 'டேட்டா சேவர்',
    dataSaverSub: '480p மற்றும் குறைந்த டேட்டா',
    logOut: 'வெளியேறு',
    premiumMember: 'பிரீமியம் உறுப்பினர்',
    changeCover: 'கவர் மாற்று',
    installApp: 'ஆப் நிறுவு',
  },
  te: {
    home: 'హోమ్',
    kdramas: 'కే-డ్రామా',
    cdramas: 'సీ-డ్రామా',
    movies: 'సినిమాలు',
    hindiDubbed: 'హిందీ డబ్',
    myList: 'నా జాబితా',
    surpriseMe: 'సర్ప్రైజ్',
    appUpdate: 'యాప్ అప్‌డేట్',
    updated: 'అప్‌డేట్ అయింది',
    update: 'అప్‌డేట్',
    search: 'వెతకండి',
    clips: 'క్లిప్స్',
    profile: 'ప్రొఫైల్',
    watchlist: 'వాచ్‌లిస్ట్',
    guide: 'గైడ్',
    play: 'ప్లే',
    moreInfo: 'మరింత సమాచారం',
    resume: 'కొనసాగించు',
    seeAll: 'అన్నీ చూడండి',
    viewAll: 'అన్నీ చూడండి',
    continueWatching: 'చూడటం కొనసాగించండి',
    top10Trending: '🔥 టాప్ 10 ట్రెండింగ్',
    recommendedForYou: '🎯 మీ కోసం ప్రత్యేకం',
    aboutSeries: 'సిరీస్ గురించి',
    castAndCrew: 'నటీనటులు',
    director: 'దర్శకుడు',
    episodes: 'ఎపిసోడ్లు',
    similarSeries: 'సమాన సిరీస్',
    readFullStoryline: 'పూర్తి కథ చదవండి',
    watched: 'చూసినవి',
    inWatchlist: 'జాబితాలో',
    watchTime: 'సమయం',
    myWatchHistory: 'నా వాచ్ హిస్టరీ',
    continueWhereLeftOff: 'ఆపిన దగ్గర నుండి చూడండి',
    downloads: 'డౌన్‌లోడ్లు',
    notifications: 'నోటిఫికేషన్లు',
    continueLabel: 'కొనసాగించు',
    accountOptions: 'ఖాతా సెట్టింగ్స్',
    editProfile: 'ప్రొఫైల్ మార్చు',
    accountSecurity: 'ఖాతా భద్రత',
    language: 'భాష',
    chooseLanguage: 'యాప్ భాష ఎంచుకోండి',
    helpSupport: 'సహాయం & మద్దతు',
    aboutApp: 'AsiaFlix Prime గురించి',
    dataSaver: 'స్మార్ట్ డేటా సేవర్',
    dataSaverSub: '480p క్వాలిటీ & డేటా పొదుపు',
    logOut: 'లాగ్ అవుట్',
    premiumMember: 'ప్రీమియం సభ్యుడు',
    changeCover: 'కవర్ మార్చు',
    installApp: 'యాప్ ఇన్‌స్టాల్',
  },
  ur: {
    home: 'ہوم',
    kdramas: 'کے ڈرامہ',
    cdramas: 'سی ڈرامہ',
    movies: 'فلمیں',
    hindiDubbed: 'ہندی ڈب',
    myList: 'میری فہرست',
    surpriseMe: 'سرپرائز',
    appUpdate: 'ایپ اپ ڈیٹ',
    updated: 'اپ ڈیٹ شدہ',
    update: 'اپ ڈیٹ',
    search: 'تلاش کریں',
    clips: 'کلپس',
    profile: 'پروفائل',
    watchlist: 'واچ لسٹ',
    guide: 'گائیڈ',
    play: 'چلائیں',
    moreInfo: 'مزید معلومات',
    resume: 'جاری رکھیں',
    seeAll: 'سب دیکھیں',
    viewAll: 'سب دیکھیں',
    continueWatching: 'دیکھنا جاری رکھیں',
    top10Trending: '🔥 ٹاپ 10 ٹرینڈنگ',
    recommendedForYou: '🎯 آپ کے لیے خاص',
    aboutSeries: 'سیریز کے بارے میں',
    castAndCrew: 'اداکار اور عملہ',
    director: 'ہدایت کار',
    episodes: 'اقساط',
    similarSeries: 'ملتی جلتی سیریز',
    readFullStoryline: 'مکمل کہانی پڑھیں',
    watched: 'دیکھی گئیں',
    inWatchlist: 'فہرست میں',
    watchTime: 'وقت',
    myWatchHistory: 'میری واچ ہسٹری',
    continueWhereLeftOff: 'جہاں چھوڑا تھا وہیں سے شروع کریں',
    downloads: 'ڈاؤن لوڈز',
    notifications: 'اطلاعات',
    continueLabel: 'جاری رکھیں',
    accountOptions: 'اکاؤنٹ آپشنز',
    editProfile: 'پروفائل ترمیم',
    accountSecurity: 'اکاؤنٹ سیکیورٹی',
    language: 'زبان',
    chooseLanguage: 'ایپ کی زبان منتخب کریں',
    helpSupport: 'مدد اور سپورٹ',
    aboutApp: 'AsiaFlix Prime کے بارے میں',
    dataSaver: 'اسمارٹ ڈیٹا سیور',
    dataSaverSub: '480p کوالٹی اور ڈیٹا بچت',
    logOut: 'لاگ آؤٹ',
    premiumMember: 'پریمیم ممبر',
    changeCover: 'کور تبدیل کریں',
    installApp: 'ایپ انسٹال',
  },
  bho: {
    home: 'होम',
    kdramas: 'के-ड्रामा',
    cdramas: 'सी-ड्रामा',
    movies: 'फिलिम',
    hindiDubbed: 'हिंदी डब',
    myList: 'हमर लिस्ट',
    surpriseMe: 'सरप्राइज़',
    appUpdate: 'ऐप अपडेट',
    updated: 'अपडेट बा',
    update: 'अपडेट',
    search: 'खोजीं',
    clips: 'क्लिप्स',
    profile: 'प्रोफ़ाइल',
    watchlist: 'वॉचलिस्ट',
    guide: 'गाइड',
    play: 'चलाईं',
    moreInfo: 'पूरा जानकारी',
    resume: 'आगे देखीं',
    seeAll: 'सब देखीं',
    viewAll: 'सब देखीं',
    continueWatching: 'देखल जारी राखीं',
    top10Trending: '🔥 टॉप 10 ट्रेंडिंग',
    recommendedForYou: '🎯 रउरा खातिर खास',
    aboutSeries: 'सीरीज़ के बारे में',
    castAndCrew: 'कलाकार लोग',
    director: 'डायरेक्टर',
    episodes: 'एपिसोड',
    similarSeries: 'अइसने सीरीज़',
    readFullStoryline: 'पूरा कहानी पढ़ीं',
    watched: 'देखल गइल',
    inWatchlist: 'लिस्ट में',
    watchTime: 'समय',
    myWatchHistory: 'हमर वॉच हिस्ट्री',
    continueWhereLeftOff: 'जहाँ छोड़ले रहीं उहीं से देखीं',
    downloads: 'डाउनलोड',
    notifications: 'नोटिफ़िकेशन',
    continueLabel: 'जारी राखीं',
    accountOptions: 'अकाउंट सेटिंग',
    editProfile: 'प्रोफ़ाइल बदलीं',
    accountSecurity: 'अकाउंट सुरक्षा',
    language: 'भाषा',
    chooseLanguage: 'ऐप के भाषा चुनीं',
    helpSupport: 'मदद केंद्र',
    aboutApp: 'AsiaFlix Prime के बारे में',
    dataSaver: 'डेटा सेवर',
    dataSaverSub: '480p में कम डेटा खर्चा',
    logOut: 'लॉग आउट',
    premiumMember: 'प्रीमियम मेंबर',
    changeCover: 'कवर बदलीं',
    installApp: 'ऐप इंस्टॉल',
  },
  mr: {
    home: 'होम',
    kdramas: 'के-ड्रामा',
    cdramas: 'सी-ड्रामा',
    movies: 'चित्रपट',
    hindiDubbed: 'हिंदी डब',
    myList: 'माझी यादी',
    surpriseMe: 'सरप्राईज',
    appUpdate: 'अ‍ॅप अपडेट',
    updated: 'अपडेटेड',
    update: 'अपडेट',
    search: 'शोधा',
    clips: 'क्लिप्स',
    profile: 'प्रोफाइल',
    watchlist: 'वॉचलिस्ट',
    guide: 'गाइड',
    play: 'पहा',
    moreInfo: 'अधिक माहिती',
    resume: 'पुढे पहा',
    seeAll: 'सर्व पहा',
    viewAll: 'सर्व पहा',
    continueWatching: 'पाहणे सुरू ठेवा',
    top10Trending: '🔥 टॉप १० ट्रेंडिंग',
    recommendedForYou: '🎯 तुमच्यासाठी खास',
    aboutSeries: 'मालिकेबद्दल',
    castAndCrew: 'कलाकार आणि क्रू',
    director: 'दिग्दर्शक',
    episodes: 'भाग',
    similarSeries: 'समान मालिका',
    readFullStoryline: 'संपूर्ण कथा वाचा',
    watched: 'पाहिलेले',
    inWatchlist: 'यादीत',
    watchTime: 'पाहण्याचा वेळ',
    myWatchHistory: 'माझा वॉच इतिहास',
    continueWhereLeftOff: 'जिथून सोडले होते तिथून पुढे पहा',
    downloads: 'डाउनलोड्स',
    notifications: 'सूचना',
    continueLabel: 'पुढे पहा',
    accountOptions: 'खाते पर्याय',
    editProfile: 'प्रोफाइल संपादित करा',
    accountSecurity: 'खाते सुरक्षा',
    language: 'भाषा',
    chooseLanguage: 'अ‍ॅपची भाषा निवडा',
    helpSupport: 'मदत व सपोर्ट',
    aboutApp: 'AsiaFlix Prime बद्दल',
    dataSaver: 'स्मार्ट डेटा सेव्हर',
    dataSaverSub: '480p गुणवत्ता आणि डेटा बचत',
    logOut: 'लॉग आउट',
    premiumMember: 'प्रीमियम सदस्य',
    changeCover: 'कव्हर बदला',
    installApp: 'अ‍ॅप इंस्टॉल',
  },
};

export function getSavedAppLanguage(): AppLanguageCode {
  if (typeof window === 'undefined') return 'en';
  try {
    const raw = (localStorage.getItem(APP_LANGUAGE_STORAGE_KEY) || '').trim() as AppLanguageCode;
    if (APP_LANGUAGES.some((l) => l.code === raw)) return raw;
  } catch {
    // ignore storage errors
  }
  return 'en';
}

export function setSavedAppLanguage(code: AppLanguageCode): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(APP_LANGUAGE_STORAGE_KEY, code);
  } catch {
    // ignore storage errors
  }
  window.dispatchEvent(new CustomEvent(APP_LANG_UPDATED_EVENT, { detail: code }));
}

export function translateUi(lang: AppLanguageCode, key: TranslationKey): string {
  const dict = TRANSLATIONS[lang];
  return (dict && dict[key]) || EN_DICT[key] || key;
}

export function getLanguageNativeLabel(code: AppLanguageCode): string {
  return APP_LANGUAGES.find((l) => l.code === code)?.nativeLabel || 'English';
}

export function useAppTranslation(): {
  lang: AppLanguageCode;
  setLang: (code: AppLanguageCode) => void;
  t: (key: TranslationKey) => string;
} {
  const [lang, setLangState] = useState<AppLanguageCode>(() => getSavedAppLanguage());

  useEffect(() => {
    const sync = () => setLangState(getSavedAppLanguage());
    const onStorage = (e: StorageEvent) => {
      if (e.key === APP_LANGUAGE_STORAGE_KEY) sync();
    };
    window.addEventListener(APP_LANG_UPDATED_EVENT, sync);
    window.addEventListener('storage', onStorage);
    return () => {
      window.removeEventListener(APP_LANG_UPDATED_EVENT, sync);
      window.removeEventListener('storage', onStorage);
    };
  }, []);

  const setLang = (code: AppLanguageCode) => {
    setSavedAppLanguage(code);
    setLangState(code);
  };

  const t = (key: TranslationKey) => translateUi(lang, key);

  return { lang, setLang, t };
}
