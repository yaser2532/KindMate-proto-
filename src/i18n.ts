/**
 * Bilingual translations and date localization (`src/i18n.ts`).
 *
 * Purpose:
 *   Provides English (`en`) and everyday spoken Tamil (`ta`) strings for
 *   the entire application, persisted language selection with in-memory fallback,
 *   template interpolation, and dev-only missing-key warnings.
 *
 * Public exports:
 *   - Lang, TranslationDict, EN_STRINGS, TA_STRINGS
 *   - getSavedLang, saveLang, t, formatDisplayDate
 */

import { safeLocalGet, safeLocalSet } from './storage';

export type Lang = 'en' | 'ta';

export const EN_STRINGS = {
  appName: 'KindMate',
  skipToContent: 'Skip to main content',
  langEn: 'EN',
  langTa: 'தமிழ்',
  langToggleLabel: 'Language',
  themeToggleToDark: 'Switch to dark theme',
  themeToggleToLight: 'Switch to light theme',
  whatsappHeaderAria: 'Contact KindMate on WhatsApp',
  whatsappLabel: 'WhatsApp',
  callLabel: 'Call',

  // Navigation & Install App
  navHome: 'Home',
  navContact: 'Contact',
  navAbout: 'About',
  navMenuOpenAria: 'Open navigation menu',
  navMenuCloseAria: 'Close navigation menu',
  navInstallApp: 'Install App',
  navThemeLight: 'Light mode',
  navThemeDark: 'Dark mode',
  navQuickSupport: 'Quick support',
  menuThemeLabel: 'Appearance',
  menuAreaSub: 'Vaniyambadi (~{km} km)',
  menuInstallSub: 'Add to home screen',

  offlineBanner: 'You are offline. You can browse, but you need internet to book.',
  updateBannerText: 'A new version of KindMate is ready.',
  updateBannerAction: 'Update available',
  quotaBannerText: 'Google Maps quota exceeded or API key needs attention.',
  quotaBannerLink: 'View quota troubleshooting',
  fatalHeading: 'Something went wrong',
  fatalBody: 'Please reload the page or contact our team directly on phone or WhatsApp.',
  fatalReloadBtn: 'Reload page',

  installBannerTitle: 'Install KindMate',
  installBannerDesc: 'Quick access from your home screen for future home service requests.',
  installButton: 'Install',
  dismissButton: 'Not now',
  iosSheetTitle: 'Install KindMate on iPhone',
  iosSheetStep1: '1. Tap the Share button in Safari at the bottom of your screen.',
  iosSheetStep2: '2. Scroll down and tap "Add to Home Screen".',
  iosSheetClose: 'Got it',
  installGuideTitle: 'Use KindMate as an App',
  installGuideDesc: 'Install KindMate directly on your phone or computer for fast, one-tap service requests — no account needed.',
  installGuideStep1: '1. Open your browser menu (⋮ or Share) or click the install icon in the address bar.',
  installGuideStep2: '2. Choose "Install KindMate" or "Add to Home screen".',
  installGuideIframeNote: 'If you are viewing inside an embedded preview, open the site in a browser tab first to install.',
  installGuideOpenTab: 'Open in browser tab',
  installGuideClose: 'Close',

  // Home
  heroHeadline: 'Reliable Help for Your Home.',
  heroHeadlinePart1: 'Your Trusted',
  heroHeadlineAccent: 'Home Service Partner',
  heroSubtitle: 'Book trusted home-service professionals for your everyday household needs.',
  heroCta: 'Explore Our Services',
  heroAreaNote: 'Serving households in Vaniyambadi',
  heroShortTap: 'Tap. Tell us. We call.',
  heroShortSorted: 'Plumbing and electrical, sorted.',
  chipPlumbing: 'Plumbing',
  chipElectrical: 'Electrical',
  chipWeCallYou: 'We call you',
  marqueeText: 'Plumbing  ·  Electrical  ·  Vaniyambadi  ·  We call you back',
  homeServiceAreaBtn: 'Service Area',

  servicesHeading: 'Available Services',
  servicesSubheading: 'Choose a service to send a request. Our team calls you to confirm.',
  selectServiceBtn: 'SELECT SERVICE',

  explainerHeading: 'Book in 30 seconds',
  explainerPlayBtn: 'Watch quick guide',

  mapHeading: 'Service Area — Vaniyambadi',
  mapSubheading: 'Currently serving households across Vaniyambadi (~{km} km service radius).',
  mapLoading: 'Loading Vaniyambadi map…',
  mapSelectedArea: 'Service coverage',
  mapAreaRadiusNote: 'Approx. {km} km service radius around Vaniyambadi town',
  mapBookPlumbing: 'Book Plumbing here',
  mapBookElectrical: 'Book Electrical here',
  mapOpenExternal: 'Open in Google Maps',
  mapFallbackTitle: 'Serving Vaniyambadi, Tamil Nadu',
  mapFallbackDesc: 'Live map preview is unavailable right now, but you can still book any area in Vaniyambadi.',
  mapRetryBtn: 'Show live map',
  waFloatAria: 'Chat with KindMate on WhatsApp',

  howItWorksHeading: 'How It Works',
  step1Title: '1. You send a request',
  step1Desc: 'Pick a service and share your problem and address in a quick form.',
  step2Title: '2. Our team calls you',
  step2Desc: 'We call your mobile number to understand the problem clearly.',
  step3Title: '3. We arrange a suitable technician',
  step3Desc: 'Our team coordinates with a local technician for your work.',
  step4Title: '4. We confirm your appointment',
  step4Desc: 'We confirm the visit time and estimated cost with you before work starts.',

  trustHeading: 'What You Can Expect',
  trust1: 'Our team calls to understand your problem',
  trust2: 'No payment on this website',
  trust3: 'Your details are used only to arrange your service',
  trust4: 'Currently serving Vaniyambadi',

  // Footer
  footerServiceAreaLabel: 'Service area',
  footerServiceAreaValue: 'Vaniyambadi, Tamil Nadu',
  footerPrivacy: 'Privacy Policy',
  footerTerms: 'Terms & Conditions',
  footerInstallIos: 'Add to iPhone Home Screen',
  footerCopyright: '© {year} KindMate. All rights reserved.',
  fxToggleLabel: 'Effects:',
  fxOn: 'On',
  fxReduced: 'Reduced',

  // Booking Form
  bookPageTitle: 'Request a Service',
  bookSubtitle: 'Every booking is a request. Our team calls you to arrange a technician and confirm.',
  selectedServiceLabel: 'Selected service',
  changeServiceLink: 'Change',
  clearFormBtn: 'Clear form',
  clearFormDoneToast: 'Form cleared.',
  requiredTag: 'Required',
  optionalTag: 'Optional',
  wizardBackBtn: 'Back',
  wizardNextBtn: 'Next',
  wizardStepOf: 'Step {current} of {total}',
  wizardCloseAria: 'Back to services',

  section1Title: '1. Your Details',
  section2Title: '2. Problem Details',
  section3Title: '3. Service Address',
  section4Title: '4. Preferred Appointment',
  section5Title: '5. Consent & Submit',
  pillStep1: 'Your details',
  pillStep2: 'Problem',
  pillStep3: 'Address',
  pillStep4: 'Appointment',
  pillStep5: 'Consent',

  fullNameLabel: 'Full Name',
  fullNamePlaceholder: 'e.g. Karthik Raja',
  fullNameHint: 'Enter your name (2 to 60 characters).',

  mobileLabel: 'Mobile Number',
  mobilePlaceholder: '10-digit mobile number',
  mobileHint: 'Enter a 10-digit Indian mobile number. Our team will call this number.',

  altMobileLabel: 'Alternative Mobile Number',
  altMobilePlaceholder: 'Another 10-digit number',
  altMobileHint: 'In case the primary number is unreachable.',

  urgentLabel: 'Is this an urgent service request?',
  urgentNo: 'No, standard visit',
  urgentYes: 'Yes, urgent',
  urgentNotice: 'We will try to contact you as soon as possible. We cannot guarantee a time.',

  problemLabel: 'Describe the problem',
  problemPlaceholder: 'Tell us what is happening (for example: kitchen sink tap is leaking continuously)...',
  problemChipsLabel: 'Common issues (tap to add):',
  problemCounter: '{count} / 1000 characters',

  photosLabel: 'Photos of the issue',
  photosHint: 'Up to {max} photos (JPG or PNG). Photos are resized on your phone and location (EXIF/GPS) data is removed before sending.',
  photosChooseBtn: 'Add photos',
  photosRemoveAria: 'Remove photo',

  houseLabel: 'House / Building / Door No.',
  housePlaceholder: 'e.g. No. 14, First Floor',

  streetLabel: 'Street Name',
  streetPlaceholder: 'e.g. Mosque Street',

  areaLabel: 'Area / Locality',
  areaPlaceholder: 'e.g. Amburpet',

  cityLabel: 'City / Town',
  cityDefault: 'Vaniyambadi',
  citySoftNote: 'We currently serve Vaniyambadi. We will check if we can reach you.',

  landmarkLabel: 'Landmark',
  landmarkPlaceholder: 'e.g. Near Government Hospital',

  mapsLinkLabel: 'Google Maps Location Link',
  mapsLinkPlaceholder: 'https://maps.app.goo.gl/...',
  mapsLinkHint: 'Optional: tap on the map below to set a pin, or paste a Google Maps Share link.',

  pickerHeading: 'Pin your location on the map (optional)',
  pickerHint: 'Tap anywhere on the map or drag the pin to mark your house. Location sharing is completely optional.',
  pickerUseLocationBtn: 'Use my current location',
  pickerLocating: 'Getting your location…',
  pickerClearPinBtn: 'Clear pin',
  pickerPickedNote: 'Pin selected: {lat}, {lng}',
  pickerOutsideNote: 'This pin appears outside our ~{km} km Vaniyambadi area. You can still submit — our team will check availability.',
  pickerGeoDenied: 'Location access was denied. Tap the map to place a pin or type your address below.',
  pickerGeoTimeout: 'Could not get GPS location in time. Please tap the map to place a pin instead.',
  pickerGeoUnsupported: 'Location sharing is unavailable on this browser. Please tap the map or type your address.',
  pickerSearchPlaceholder: 'Search area or street in Vaniyambadi',
  pickerUnavailable: 'Live map could not load. Please enter your address or paste a Google Maps link manually.',

  dateLabel: 'Preferred Service Date',
  dateHint: 'Choose today or up to {days} days ahead.',

  slotLabel: 'Preferred Time Slot',
  slotMorning: 'Morning',
  slotAfternoon: 'Afternoon',
  slotEvening: 'Evening',

  notesLabel: 'Additional Instructions / Notes',
  notesPlaceholder: 'Gate code, call before coming, best time to call, etc.',
  notesCounter: '{count} / 500 characters',

  privacySummaryTitle: 'How we use your details',
  privacySummaryBody: 'We collect your name, mobile numbers, address, problem description, optional photos, and consent record only to arrange your service request. Only authorised KindMate team members can view them. Uploaded photos are re-encoded to strip location data and deleted {photoDays} days after completion or cancellation; booking records are kept for {dataDays} days.',
  consentText: 'I agree that KindMate may contact me regarding this service request and understand that my booking is subject to confirmation.',

  bookServiceBtn: 'BOOK SERVICE',
  sendingBtn: 'Sending...',
  sendingOverlayMsg: 'Sending your request. Please do not close this page.',

  // Validation & Errors
  errSummaryTitle: 'Please check the highlighted fields ({count}):',
  errFullName: 'Please enter a valid name (2–60 letters, spaces, dots, hyphens, or apostrophes).',
  errMobile: 'Please enter a valid 10-digit Indian mobile number starting with 6, 7, 8, or 9.',
  errAltMobile: 'Please enter a valid 10-digit Indian mobile number different from your primary number.',
  errProblem: 'Please describe the problem in at least 10 characters (up to 1000).',
  errHouse: 'Please enter your house or building number (1–40 characters).',
  errStreet: 'Please enter your street name (2–80 characters).',
  errArea: 'Please enter your area or locality (2–80 characters).',
  errCity: 'Please enter your city or town (2–60 characters).',
  errLandmark: 'Landmark must be 80 characters or fewer.',
  errMapsLink: 'Please paste a valid https Google Maps link (google.com/maps, maps.app.goo.gl, or goo.gl/maps).',
  errLocation: 'Selected map coordinates look invalid. Please clear or pick a pin within India.',
  errDate: 'Please select a valid date between today and {days} days from now.',
  errSlot: 'Please choose a preferred time slot.',
  errNotes: 'Notes must be 500 characters or fewer.',
  errConsent: 'Please tick the consent box so our team can contact you.',
  errTurnstile: 'Please complete the verification check.',
  errPhotoTooLarge: 'One of the selected photos is over 15 MB. Please choose a smaller photo.',
  errPhotoDecode: 'Please choose a JPG or PNG photo.',
  errPhotoLimit: 'You can attach up to {max} photos.',
  errOfflineSubmit: 'You are currently offline. Please connect to the internet to submit your booking, or call us directly.',

  // API Error states
  apiBusyMsg: 'Many requests right now. Please try again in a minute.',
  apiClosedMsg: 'Online booking requests are temporarily paused. Please call or message us on WhatsApp.',
  apiErrorMsg: 'We could not send your request. Your details are still here.',
  retryBtn: 'Retry sending',

  // Confirmation (#/done)
  doneHeading: 'Your Booking Request Has Been Submitted!',
  doneStampLabel: 'REQUEST SENT',
  doneMessage: 'Thank you for choosing KindMate. Our team has received your service request and will contact you shortly.',
  doneRequestNote: 'Please note: This is a booking request. Our team will call you to confirm the visit time and service charges.',
  doneRefLabel: 'Booking Reference Number',
  doneKeepNote: 'Please keep this number for any follow-up.',
  doneCopyBtn: 'Copy ID',
  doneCopiedToast: 'Booking reference copied!',
  doneServiceLabel: 'Requested service',
  doneNextHeading: 'What happens next?',
  doneWhatsappBtn: 'CONTACT US ON WHATSAPP',
  doneWhatsappPrefill: 'Hello KindMate Team, I have submitted a service booking request. My booking reference is {id}. I would like assistance with my booking.',
  doneBookAnotherBtn: 'Book another service',

  // Contact Us (#/contact)
  contactTitle: 'Contact Us',
  contactSupportTitle: 'Customer Support',
  contactSupportDesc: 'Have a question or need assistance? Our team is just a call away.',
  contactCallBtn: 'Call Us',
  contactEmailTitle: 'Email Us',
  contactEmailDesc: "Drop us an email and we'll get back to you.",
  contactEmailBtn: 'Send Email',
  contactWaTitle: 'Chat on WhatsApp',
  contactWaDesc: 'Get quick support via WhatsApp.',
  contactWaBtn: 'Chat Now',

  // About Us (#/about)
  aboutTitle: 'About Us',
  aboutTabOverview: 'Overview',
  aboutTabMission: 'Mission',
  aboutTabWhy: 'Why Us',
  aboutTabLegal: 'Legal',
  aboutTabOverviewMission: 'About & Mission',
  aboutTabWhyLegal: 'Why Us & Legal',
  aboutUsCardTitle: 'About Us',
  aboutPlatformDesc: 'KindMate connects households in Vaniyambadi with trusted local plumbing and electrical technicians through simple call-confirmed requests — no account or upfront payment needed.',
  aboutMissionTitle: 'Our Mission',
  aboutMissionBody: 'To make everyday home maintenance effortless, transparent, and dependable for every household — backed by prompt phone support and verified local professionals.',
  aboutWhyTitle: 'Why KindMate',
  aboutWhy1: 'Easy service booking',
  aboutWhy2: 'Convenient customer support',
  aboutWhy3: 'Reliable service experience',
  aboutWhy4: 'Simple and transparent process',
  aboutServingNote: 'Serving households across Vaniyambadi with plumbing and electrical support — no account or online payment required.',
  aboutLegalTitle: 'Legal & Information',
  aboutPolicyBooking: 'Booking & Cancellation Policy — Call or WhatsApp anytime with your booking ID to reschedule or cancel.',
  footerRefund: 'Refund & Cancellation Policy',

  // Legal pages & modals
  draftBanner: 'DRAFT — To be reviewed by a lawyer before launch.',
  backHome: 'Back to Home',
  privacyTitle: 'Privacy Policy',
  privacyIntro: 'KindMate respects your privacy and collects only the details needed to coordinate your home-service request in Vaniyambadi.',
  privacySections: [
    {
      heading: '1. Information We Collect',
      body: 'We collect your full name, primary and optional alternative mobile numbers, complete service address (house/building, street, area, city, optional landmark, optional Google Maps link), service category, urgency flag, problem description, optional additional notes, up to 3 optional problem photos, preferred date and time slot, selected language, and your consent record (timestamp and consent version).',
    },
    {
      heading: '2. Why We Collect It',
      body: 'Your information is used strictly to call you back, understand the household issue, arrange a suitable technician, and confirm your appointment. We do not sell your data or use it for third-party advertising.',
    },
    {
      heading: '3. Who Can See Your Data',
      body: 'Only authorised KindMate team members can access booking records and photos. We never publish customer phone numbers, addresses, or photos publicly.',
    },
    {
      heading: '4. Photo Handling & Map Privacy',
      body: 'Any photos you attach are compressed and re-encoded on your device before upload, which strips hidden camera metadata such as EXIF and GPS coordinates. Photos are stored in private Google Drive folders accessible only to authorised team members. If you open the interactive map or drop a location pin, map requests and optional pin coordinates are processed via Google Maps under Google’s privacy policy; GPS access only happens if you explicitly tap "Use my current location".',
    },
    {
      heading: '5. Storage & Retention',
      body: 'Booking data and photos are stored securely on Google Workspace services (Google Sheets and Google Drive). Photos for completed or cancelled bookings are deleted {photoDays} days after completion or cancellation. Personal booking details are removed after {dataDays} days, keeping only anonymous reference, service, status, and billing totals.',
    },
    {
      heading: '6. No Payments & No Tracking Cookies',
      body: 'KindMate does not collect payments or card details on this website. We do not use advertising trackers or third-party analytics cookies. Your browser only stores language preference, theme preference, install-banner dismissal, last booking reference, and temporary form drafts.',
    },
    {
      heading: '7. Corrections, Deletion & Grievance Contact',
      body: 'You may request correction or deletion of your booking details at any time by calling or messaging us on WhatsApp using the contact links below. Grievance contact: {grievanceName} — {grievanceContact}.',
    },
  ],

  termsTitle: 'Terms and Conditions',
  termsIntro: 'Please read these plain-language terms before submitting a service request through KindMate.',
  termsSections: [
    {
      heading: '1. Requests Only — Subject to Confirmation',
      body: 'Submitting this form creates a service request, not a confirmed appointment. The KindMate team will call your mobile number to discuss the work, check technician availability, and confirm the visit.',
    },
    {
      heading: '2. No Guaranteed Time or Fixed Price Online',
      body: 'Preferred dates, time slots, and urgent requests indicate your preference only. We do not guarantee arrival times on this website. Estimated charges are discussed and confirmed with you by our team or technician before work begins.',
    },
    {
      heading: '3. No Online Payments',
      body: 'KindMate does not process or accept any payments through this website.',
    },
    {
      heading: '4. Service Area',
      body: 'KindMate currently serves Vaniyambadi, Tamil Nadu. Requests from nearby areas are reviewed case-by-case and depend on technician availability.',
    },
    {
      heading: '5. Cancellations & Rescheduling',
      body: 'To cancel or reschedule a booking request, please call us or contact us on WhatsApp with your booking reference number.',
    },
    {
      heading: '6. Limitation of Liability',
      body: 'KindMate acts as a managed service coordinator connecting households with local technicians. While we take care in coordinating reliable help, KindMate is not liable for indirect losses, delays caused by circumstances beyond reasonable control, or issues arising from inaccurate information provided in the request.',
    },
  ],

  refundTitle: 'Refund & Cancellation Policy',
  refundIntro: 'Clear rules for cancelling, rescheduling, or handling service charges on KindMate requests.',
  refundSections: [
    {
      heading: '1. Free Request Cancellation Before Dispatch',
      body: 'Submitting a booking request on KindMate does not charge your card or wallet. You may cancel or reschedule free of charge anytime before a technician is dispatched by calling or messaging us on WhatsApp with your booking reference ID.',
    },
    {
      heading: '2. On-Site Inspection & Payment Terms',
      body: 'No payments are processed on this website. All service or inspection estimates are shared clearly with you before work begins, and payments are settled directly only for confirmed and completed work.',
    },
    {
      heading: '3. Rescheduling & No-Show Adjustments',
      body: 'If you need to change your preferred visit window, contact our support desk in advance and we will gladly re-coordinate a convenient time slot with the technician.',
    },
    {
      heading: '4. Resolution & Support Assistance',
      body: 'If you have any concern regarding work quality or charges agreed during a visit, reach out within 48 hours via Customer Support or WhatsApp with your booking ID so our team can review and resolve it promptly.',
    },
  ],
} as const;

/* ============================================================================
 * TAMIL TRANSLATIONS BLOCK (Spoken, simple everyday Tamil for customers)
 * NOTE: Please have a native Tamil speaker proofread this block before launch.
 * ============================================================================ */
export const TA_STRINGS: { [K in keyof typeof EN_STRINGS]: typeof EN_STRINGS[K] extends readonly { heading: string; body: string }[] ? readonly { heading: string; body: string }[] : string } = {
  appName: 'KindMate',
  skipToContent: 'முக்கிய பகுதிக்குச் செல்லவும்',
  langEn: 'EN',
  langTa: 'தமிழ்',
  langToggleLabel: 'மொழி',
  themeToggleToDark: 'இருள் தோற்றத்திற்கு மாற்றுக',
  themeToggleToLight: 'வெளிச்ச தோற்றத்திற்கு மாற்றுக',
  whatsappHeaderAria: 'KindMate-ஐ WhatsApp-ல் தொடர்பு கொள்ளவும்',
  whatsappLabel: 'WhatsApp',
  callLabel: 'அழைக்கவும்',

  // Navigation & Install App
  navHome: 'முகப்பு',
  navContact: 'தொடர்பு',
  navAbout: 'எங்களைப் பற்றி',
  navMenuOpenAria: 'வழிசெலுத்தல் மெனுவைத் திறக்கவும்',
  navMenuCloseAria: 'வழிசெலுத்தல் மெனுவை மூடவும்',
  navInstallApp: 'செயலி நிறுவுக',
  navThemeLight: 'வெளிச்ச தோற்றம்',
  navThemeDark: 'இருள் தோற்றம்',
  navQuickSupport: 'விரைவு உதவி',
  menuThemeLabel: 'தோற்றம்',
  menuAreaSub: 'வாணியம்பாடி (~{km} கி.மீ)',
  menuInstallSub: 'முகப்புத் திரையில் சேர்க்க',

  offlineBanner: 'இப்போது இணையம் இல்லை. பக்கங்களைப் பார்க்கலாம், ஆனால் booking செய்ய இணையம் தேவை.',
  updateBannerText: 'KindMate செயலியின் புதிய பதிப்பு தயாராக உள்ளது.',
  updateBannerAction: 'புதுப்பிக்கவும்',
  // [REVIEW TA] Maps quota & fatal error
  quotaBannerText: 'Google Maps அளவு முடிந்துவிட்டது அல்லது API key சரிபார்க்க வேண்டும்.',
  quotaBannerLink: 'விவரங்களைப் பார்க்க',
  fatalHeading: 'தொழில்நுட்பச் சிக்கல் ஏற்பட்டது',
  fatalBody: 'பக்கத்தை மீண்டும் ஏற்றவும் அல்லது தொலைபேசி / WhatsApp வழியாகத் தொடர்பு கொள்ளவும்.',
  fatalReloadBtn: 'பக்கத்தை மீண்டும் ஏற்றுக',

  installBannerTitle: 'KindMate-ஐ நிறுவுக',
  installBannerDesc: 'எளிதாக service booking செய்ய உங்கள் போன் முகப்புத் திரையில் சேர்க்கவும்.',
  installButton: 'நிறுவுக',
  dismissButton: 'பிறகு',
  iosSheetTitle: 'iPhone-ல் KindMate சேர்க்கும் முறை',
  iosSheetStep1: '1. Safari கீழே உள்ள Share பொத்தானைத் தட்டவும்.',
  iosSheetStep2: '2. கீழே சென்று "Add to Home Screen" என்பதைத் தேர்ந்தெடுக்கவும்.',
  iosSheetClose: 'சரி',
  installGuideTitle: 'KindMate-ஐ செயலியாகப் பயன்படுத்துக',
  installGuideDesc: 'கணக்கு உருவாக்காமலேயே விரைவாக சேவை பதிவு செய்ய KindMate-ஐ உங்கள் போன் அல்லது கணினியில் நிறுவவும்.',
  installGuideStep1: '1. பிரவுசர் மெனுவை (⋮ அல்லது Share) திறக்கவும் அல்லது முகவரிப் பட்டியில் உள்ள நிறுவு (Install) குறியீட்டைத் தட்டவும்.',
  installGuideStep2: '2. "Install KindMate" அல்லது "Add to Home screen" என்பதைத் தேர்ந்தெடுக்கவும்.',
  installGuideIframeNote: 'நீங்கள் முன்னோட்டச் சாளரத்தில் இருந்தால், முதலில் புதிய பிரவுசர் தாவலில் திறந்து நிறுவவும்.',
  installGuideOpenTab: 'பிரவுசர் தாவலில் திற',
  installGuideClose: 'மூடு',

  // Home
  heroHeadline: 'உங்கள் வீட்டு வேலைகளுக்கு நம்பகமான உதவி.',
  heroHeadlinePart1: 'உங்கள் நம்பகமான',
  heroHeadlineAccent: 'வீட்டுச் சேவைத் துணை',
  heroSubtitle: 'தினசரி வீட்டுத் தேவைகளுக்கு நம்பகமான தொழில்நுட்ப வல்லுநர்களை எளிதாக பதிவு செய்யுங்கள்.',
  heroCta: 'சேவைகளைப் பார்க்கவும்',
  heroAreaNote: 'தற்போது வாணியம்பாடி பகுதியில் சேவை அளிக்கப்படுகிறது',
  // [REVIEW TA] New motion/UI copy below
  heroShortTap: 'தட்டுங்கள். சொல்லுங்கள். நாங்கள் அழைப்போம்.',
  heroShortSorted: 'பிளம்பிங் மற்றும் எலக்ட்ரிக்கல், எளிதாக.',
  chipPlumbing: 'பிளம்பிங்',
  chipElectrical: 'எலக்ட்ரிக்கல்',
  chipWeCallYou: 'நாங்கள் அழைப்போம்',
  marqueeText: 'பிளம்பிங்  ·  எலக்ட்ரிக்கல்  ·  வாணியம்பாடி  ·  நாங்கள் அழைத்துப் பேசுவோம்',
  homeServiceAreaBtn: 'சேவைப் பகுதி',

  servicesHeading: 'கிடைக்கும் சேவைகள்',
  servicesSubheading: 'தேவையான சேவையைத் தேர்ந்தெடுத்து விண்ணப்பம் அனுப்புங்கள். எங்கள் குழு அழைத்து உறுதி செய்யும்.',
  selectServiceBtn: 'சேவையைத் தேர்ந்தெடுக்கவும்',

  // [REVIEW TA] Explainer & Live Map copy
  explainerHeading: '30 வினாடிகளில் பதிவு செய்யும் முறை',
  explainerPlayBtn: 'சிறிய வழிகாட்டி பார்க்கவும்',

  mapHeading: 'சேவைப் பகுதி — வாணியம்பாடி',
  mapSubheading: 'வாணியம்பாடி நகரம் மற்றும் சுற்றியுள்ள ~{km} கி.மீ பகுதிகளில் சேவை அளிக்கிறோம்.',
  mapLoading: 'வாணியம்பாடி வரைபடம் ஏற்றப்படுகிறது…',
  mapSelectedArea: 'சேவைப் பகுதி',
  mapAreaRadiusNote: 'வாணியம்பாடி நகரத்தைச் சுற்றி சுமார் {km} கி.மீ பகுதி',
  mapBookPlumbing: 'இங்கே பிளம்பிங் பதிவு செய்க',
  mapBookElectrical: 'இங்கே எலக்ட்ரிக்கல் பதிவு செய்க',
  mapOpenExternal: 'Google Maps-ல் திறக்கவும்',
  mapFallbackTitle: 'வாணியம்பாடி, தமிழ்நாடு முழுவதும் சேவை',
  mapFallbackDesc: 'இப்போது நேரடி வரைபடம் காட்ட முடியவில்லை, ஆனால் வாணியம்பாடி முழுவதும் சேவை பதிவு செய்யலாம்.',
  mapRetryBtn: 'நேரடி வரைபடம் காட்டு',
  waFloatAria: 'KindMate-உடன் WhatsApp-ல் பேசவும்',

  howItWorksHeading: 'எப்படி வேலை செய்கிறது',
  step1Title: '1. நீங்கள் request அனுப்புவீர்கள்',
  step1Desc: 'சேவையைத் தேர்ந்தெடுத்து உங்கள் பிரச்சனை மற்றும் முகவரியைப் பதிவிடவும்.',
  step2Title: '2. எங்கள் குழு உங்களை அழைக்கும்',
  step2Desc: 'பிரச்சனையை சரியாகப் புரிந்துகொள்ள உங்கள் மொபைல் எண்ணிற்கு அழைப்போம்.',
  step3Title: '3. தகுந்த technician ஏற்பாடு செய்வோம்',
  step3Desc: 'உங்கள் வேலைக்கு ஏற்ற உள்ளூர் technician-ஐ எங்கள் குழு ஏற்பாடு செய்யும்.',
  step4Title: '4. நேரத்தை உறுதி செய்வோம்',
  step4Desc: 'வேலை தொடங்குவதற்கு முன் வரும் நேரம் மற்றும் கட்டண விவரத்தை உறுதி செய்வோம்.',

  trustHeading: 'எங்கள் உறுதிமொழிகள்',
  trust1: 'உங்கள் பிரச்சனையைப் புரிந்துகொள்ள எங்கள் குழு அழைக்கும்',
  trust2: 'இந்த இணையதளத்தில் பணம் செலுத்தத் தேவையில்லை',
  trust3: 'உங்கள் விவரங்கள் சேவை ஏற்பாடு செய்ய மட்டுமே பயன்படுத்தப்படும்',
  trust4: 'தற்போது வாணியம்பாடியில் சேவை அளிக்கப்படுகிறது',

  // Footer
  footerServiceAreaLabel: 'சேவைப் பகுதி',
  footerServiceAreaValue: 'வாணியம்பாடி, தமிழ்நாடு',
  footerPrivacy: 'தனியுரிமைக் கொள்கை',
  footerTerms: 'விதிமுறைகள்',
  footerInstallIos: 'iPhone முகப்புத் திரையில் சேர்க்க',
  footerCopyright: '© {year} KindMate. அனைத்து உரிமைகளும் பாதுகாக்கப்பட்டவை.',
  // [REVIEW TA] Footer effects toggle
  fxToggleLabel: 'இயக்கம்:',
  fxOn: 'உண்டு',
  fxReduced: 'குறைவு',

  // Booking Form
  bookPageTitle: 'சேவை பதிவு செய்யவும்',
  bookSubtitle: 'ஒவ்வொரு பதிவும் ஒரு கோரிக்கை மட்டுமே. எங்கள் குழு அழைத்து technician மற்றும் நேரத்தை உறுதி செய்யும்.',
  selectedServiceLabel: 'தேர்ந்தெடுத்த சேவை',
  changeServiceLink: 'மாற்றுக',
  clearFormBtn: 'படிவத்தை அழி',
  clearFormDoneToast: 'படிவ விவரங்கள் அழிக்கப்பட்டன.',
  requiredTag: 'கட்டாயம்',
  optionalTag: 'விருப்பம்',
  wizardBackBtn: 'பின்னே',
  wizardNextBtn: 'அடுத்தது',
  wizardStepOf: 'படி {current} / {total}',
  wizardCloseAria: 'சேவைகளுக்குத் திரும்பு',

  section1Title: '1. உங்கள் விவரங்கள்',
  section2Title: '2. பிரச்சனை விவரம்',
  section3Title: '3. வீட்டு முகவரி',
  section4Title: '4. விருப்பமான நேரம்',
  section5Title: '5. சம்மதம் மற்றும் பதிவு',
  // [REVIEW TA] Step progress pills
  pillStep1: 'விவரங்கள்',
  pillStep2: 'பிரச்சனை',
  pillStep3: 'முகவரி',
  pillStep4: 'நேரம்',
  pillStep5: 'சம்மதம்',

  fullNameLabel: 'முழு பெயர்',
  fullNamePlaceholder: 'எ.கா. கார்த்திக் ராஜா',
  fullNameHint: 'உங்கள் பெயரை உள்ளிடவும் (2 முதல் 60 எழுத்துகள்).',

  mobileLabel: 'மொபைல் எண்',
  mobilePlaceholder: '10 இலக்க மொபைல் எண்',
  mobileHint: '10 இலக்க இந்திய மொபைல் எண்ணை உள்ளிடவும். எங்கள் குழு இந்த எண்ணிற்கு அழைக்கும்.',

  altMobileLabel: 'மாற்று மொபைல் எண்',
  altMobilePlaceholder: 'வேறொரு 10 இலக்க எண்',
  altMobileHint: 'முதல் எண் கிடைக்காதபோது தொடர்பு கொள்ள.',

  urgentLabel: 'இது அவசர சேவையா?',
  urgentNo: 'இல்லை, சாதாரண பதிவு',
  urgentYes: 'ஆம், அவசரம்',
  urgentNotice: 'முடிந்தவரை விரைவாகத் தொடர்பு கொள்ள முயற்சிப்போம். குறிப்பிட்ட நேரத்திற்கு உத்தரவாதம் இல்லை.',

  problemLabel: 'பிரச்சனையை விவரிக்கவும்',
  problemPlaceholder: 'என்ன பிரச்சனை என்பதைச் சுருக்கமாக எழுதுங்கள் (எ.கா. சமையலறை குழாயில் தண்ணீர் ஒழுகுகிறது)...',
  problemChipsLabel: 'பொதுவான பிரச்சனைகள் (தொட்டுச் சேர்க்கலாம்):',
  problemCounter: '{count} / 1000 எழுத்துகள்',

  photosLabel: 'பிரச்சனையின் புகைப்படங்கள்',
  photosHint: 'அதிகபட்சம் {max} புகைப்படங்கள் (JPG அல்லது PNG). அனுப்பும் முன் அளவு குறைக்கப்பட்டு இடம் (GPS/EXIF) தகவல் நீக்கப்படும்.',
  photosChooseBtn: 'புகைப்படம் சேர்க்கவும்',
  photosRemoveAria: 'புகைப்படத்தை நீக்கவும்',

  houseLabel: 'வீடு / கட்டிடம் / கதவு எண்',
  housePlaceholder: 'எ.கா. எண் 14, முதல் தளம்',

  streetLabel: 'தெரு பெயர்',
  streetPlaceholder: 'எ.கா. மசூதி தெரு',

  areaLabel: 'பகுதி / ஏரியா',
  areaPlaceholder: 'எ.கா. ஆம்பூர்பேட்டை',

  cityLabel: 'நகரம் / ஊர்',
  cityDefault: 'Vaniyambadi',
  citySoftNote: 'தற்போது வாணியம்பாடியில் மட்டுமே சேவை அளிக்கிறோம். உங்கள் பகுதிக்கு வர முடியுமா எனப் பார்த்துச் சொல்கிறோம்.',

  landmarkLabel: 'அருகிலுள்ள அடையாளம்',
  landmarkPlaceholder: 'எ.கா. அரசு மருத்துவமனை அருகில்',

  mapsLinkLabel: 'Google Maps இருப்பிட இணைப்பு',
  mapsLinkPlaceholder: 'https://maps.app.goo.gl/...',
  mapsLinkHint: 'விருப்பம்: கீழே உள்ள வரைபடத்தில் பின் வைக்கலாம் அல்லது Google Maps Share இணைப்பை ஒட்டலாம்.',

  // [REVIEW TA] Location picker copy
  pickerHeading: 'வரைபடத்தில் வீட்டு இடத்தைக் குறிக்கவும் (விருப்பம்)',
  pickerHint: 'வரைபடத்தில் உங்கள் வீட்டைத் தட்டவும் அல்லது பின்னை நகர்த்தவும். இருப்பிடம் பகிர்வது கட்டாயமில்லை.',
  pickerUseLocationBtn: 'தற்போதைய இடத்தைப் பயன்படுத்து',
  pickerLocating: 'உங்கள் இடம் கண்டறியப்படுகிறது…',
  pickerClearPinBtn: 'பின்னை நீக்கு',
  pickerPickedNote: 'தேர்ந்தெடுத்த இடம்: {lat}, {lng}',
  pickerOutsideNote: 'இந்த இடம் வாணியம்பாடி ~{km} கி.மீ பகுதிக்கு வெளியே உள்ளது போலத் தெரிகிறது. இருப்பினும் பதிவு செய்யலாம் — எங்கள் குழு சரிபார்த்து அழைக்கும்.',
  pickerGeoDenied: 'இருப்பிட அனுமதி மறுக்கப்பட்டது. வரைபடத்தில் தட்டி பின் வைக்கலாம் அல்லது கீழே முகவரியை எழுதலாம்.',
  pickerGeoTimeout: 'GPS சிக்னல் கிடைக்கவில்லை. வரைபடத்தில் தட்டி பின் வைக்கவும்.',
  pickerGeoUnsupported: 'இந்த பிரவுசரில் இருப்பிட வசதி இல்லை. வரைபடத்தில் தட்டவும் அல்லது முகவரியை எழுதவும்.',
  pickerSearchPlaceholder: 'வாணியம்பாடியில் தெரு அல்லது பகுதியைத் தேடுங்கள்',
  pickerUnavailable: 'நேரடி வரைபடம் ஏற்ற முடியவில்லை. முகவரியை எழுதவும் அல்லது Google Maps இணைப்பை ஒட்டவும்.',

  dateLabel: 'விரும்பும் தேதி',
  dateHint: 'இன்று முதல் {days} நாட்களுக்குள் ஒரு தேதியைத் தேர்ந்தெடுக்கவும்.',

  slotLabel: 'விரும்பும் நேரப் பகுதி',
  slotMorning: 'காலை',
  slotAfternoon: 'மதியம்',
  slotEvening: 'மாலை',

  notesLabel: 'கூடுதல் குறிப்புகள்',
  notesPlaceholder: 'வருவதற்கு முன் அழைக்கவும், வீட்டு கேட் தகவல் போன்றவை...',
  notesCounter: '{count} / 500 எழுத்துகள்',

  privacySummaryTitle: 'உங்கள் தகவல்களை நாங்கள் பயன்படுத்தும் விதம்',
  privacySummaryBody: 'உங்கள் சேவை கோரிக்கையை ஏற்பாடு செய்ய மட்டுமே பெயர், மொபைல் எண், முகவரி, பிரச்சனை விவரம், புகைப்படங்கள் மற்றும் சம்மதத்தைப் பெறுகிறோம். அங்கீகரிக்கப்பட்ட KindMate குழுவினர் மட்டுமே இவற்றைப் பார்ப்பார்கள். புகைப்படங்களில் உள்ள இடம் சார்ந்த தகவல் நீக்கப்பட்டு, வேலை முடிந்த அல்லது ரத்தான {photoDays} நாட்களுக்குப் பிறகு அழிக்கப்படும். பதிவு விவரங்கள் {dataDays} நாட்களுக்குப் பிறகு நீக்கப்படும்.',
  consentText: 'இந்த சேவை தொடர்பாக KindMate என்னைத் தொடர்பு கொள்ள சம்மதிக்கிறேன்; மேலும் இது உறுதிப்படுத்தலுக்கு உட்பட்ட பதிவு என்பதைப் புரிந்துகொள்கிறேன்.',

  bookServiceBtn: 'BOOK SERVICE — பதிவு செய்யவும்',
  sendingBtn: 'அனுப்புகிறது...',
  sendingOverlayMsg: 'உங்கள் பதிவு அனுப்பப்படுகிறது. தயவுசெய்து இந்தப் பக்கத்தை மூட வேண்டாம்.',

  // Validation & Errors
  errSummaryTitle: 'தயவுசெய்து கீழ்க்காணும் {count} தகவல்களைச் சரிபார்க்கவும்:',
  errFullName: 'சரியான பெயரை உள்ளிடவும் (2 முதல் 60 எழுத்துகள்).',
  errMobile: '6, 7, 8, அல்லது 9-ல் தொடங்கும் சரியான 10 இலக்க இந்திய மொபைல் எண்ணை உள்ளிடவும்.',
  errAltMobile: 'முதல் எண்ணிலிருந்து மாறுபட்ட சரியான 10 இலக்க மொபைல் எண்ணை உள்ளிடவும்.',
  errProblem: 'பிரச்சனையைக் குறைந்தது 10 எழுத்துகளில் (1000-க்குள்) விவரிக்கவும்.',
  errHouse: 'வீடு அல்லது கட்டிட எண்ணை உள்ளிடவும் (1–40 எழுத்துகள்).',
  errStreet: 'தெரு பெயரை உள்ளிடவும் (2–80 எழுத்துகள்).',
  errArea: 'பகுதி / ஏரியா பெயரை உள்ளிடவும் (2–80 எழுத்துகள்).',
  errCity: 'நகரம் / ஊர் பெயரை உள்ளிடவும் (2–60 எழுத்துகள்).',
  errLandmark: 'அடையாளம் 80 எழுத்துகளுக்குள் இருக்க வேண்டும்.',
  errMapsLink: 'சரியான https Google Maps இணைப்பை (google.com/maps, maps.app.goo.gl, goo.gl/maps) ஒட்டவும்.',
  errLocation: 'தேர்ந்தெடுத்த வரைபட இடம் தவறானது. பின்னை நீக்கவும் அல்லது இந்தியாவிற்குள் தேர்ந்தெடுக்கவும்.',
  errDate: 'இன்று முதல் {days} நாட்களுக்குள் உள்ள சரியான தேதியைத் தேர்ந்தெடுக்கவும்.',
  errSlot: 'விரும்பும் நேரப் பகுதியைத் தேர்ந்தெடுக்கவும்.',
  errNotes: 'கூடுதல் குறிப்புகள் 500 எழுத்துகளுக்குள் இருக்க வேண்டும்.',
  errConsent: 'எங்கள் குழு உங்களைத் தொடர்பு கொள்ள சம்மதப் பெட்டியைத் தேர்ந்தெடுக்கவும்.',
  errTurnstile: 'பாதுகாப்பு சரிபார்ப்பை முடிக்கவும்.',
  errPhotoTooLarge: 'தேர்ந்தெடுத்த புகைப்படம் 15 MB-க்கு மேல் உள்ளது. சிறிய புகைப்படத்தைத் தேர்ந்தெடுக்கவும்.',
  errPhotoDecode: 'தயவுசெய்து JPG அல்லது PNG புகைப்படத்தைத் தேர்ந்தெடுக்கவும்.',
  errPhotoLimit: 'அதிகபட்சம் {max} புகைப்படங்கள் மட்டுமே சேர்க்க முடியும்.',
  errOfflineSubmit: 'இணைய இணைப்பு இல்லை. பதிவு செய்ய இணையத்தை இயக்கவும் அல்லது எங்களை நேரடியாக அழைக்கவும்.',

  // API Error states
  apiBusyMsg: 'தற்போது அதிகமான பதிவுகள் வருகின்றன. ஒரு நிமிடம் கழித்து மீண்டும் முயற்சிக்கவும்.',
  apiClosedMsg: 'ஆன்லைன் பதிவு தற்காலிகமாக நிறுத்தப்பட்டுள்ளது. தயவுசெய்து அழைக்கவும் அல்லது WhatsApp-ல் தொடர்பு கொள்ளவும்.',
  apiErrorMsg: 'உங்கள் பதிவை அனுப்ப முடியவில்லை. நீங்கள் எழுதிய விவரங்கள் பத்திரமாக உள்ளன.',
  retryBtn: 'மீண்டும் அனுப்புக',

  // Confirmation (#/done)
  doneHeading: 'உங்கள் சேவை கோரிக்கை அனுப்பப்பட்டது!',
  // [REVIEW TA] Stamp label
  doneStampLabel: 'கோரிக்கை அனுப்பப்பட்டது',
  doneMessage: 'KindMate-ஐத் தேர்ந்தெடுத்ததற்கு நன்றி. எங்கள் குழு உங்கள் பதிவைப் பெற்றுள்ளது; விரைவில் உங்களைத் தொடர்பு கொள்வோம்.',
  doneRequestNote: 'குறிப்பு: இது ஒரு கோரிக்கை மட்டுமே. எங்கள் குழு அழைத்து நேரத்தையும் கட்டணத்தையும் உறுதி செய்யும்.',
  doneRefLabel: 'பதிவு குறிப்பு எண் (Booking ID)',
  doneKeepNote: 'தொடர்பு கொள்ள இந்த எண்ணை வைத்துக்கொள்ளவும்.',
  doneCopyBtn: 'நகலெடு',
  doneCopiedToast: 'பதிவு எண் நகலெடுக்கப்பட்டது!',
  doneServiceLabel: 'தேர்ந்தெடுத்த சேவை',
  doneNextHeading: 'அடுத்து என்ன நடக்கும்?',
  doneWhatsappBtn: 'WHATSAPP-ல் தொடர்பு கொள்ளவும்',
  doneWhatsappPrefill: 'வணக்கம் KindMate குழு, நான் ஒரு சேவை booking கோரிக்கை அனுப்பியுள்ளேன். எனது booking எண் {id}. இதைப் பற்றி பேச விரும்புகிறேன்.',
  doneBookAnotherBtn: 'மற்றொரு சேவை பதிவு செய்யவும்',

  // Contact Us (#/contact)
  contactTitle: 'தொடர்பு கொள்ள',
  contactSupportTitle: 'வாடிக்கையாளர் உதவி',
  contactSupportDesc: 'ஏதேனும் கேள்வி உள்ளதா அல்லது உதவி தேவையா? எங்கள் குழு உடனே பேசத் தயாராக உள்ளது.',
  contactCallBtn: 'அழைக்கவும்',
  contactEmailTitle: 'மின்னஞ்சல் அனுப்புக',
  contactEmailDesc: 'எங்களுக்கு மின்னஞ்சல் அனுப்புங்கள், விரைவில் பதிலளிப்போம்.',
  contactEmailBtn: 'மின்னஞ்சல்',
  contactWaTitle: 'WhatsApp-ல் பேசவும்',
  contactWaDesc: 'WhatsApp வழியாக உடனடி உதவி பெறுங்கள்.',
  contactWaBtn: 'இப்போது பேசவும்',

  // About Us (#/about)
  aboutTitle: 'எங்களைப் பற்றி',
  aboutTabOverview: 'சுருக்கம்',
  aboutTabMission: 'நோக்கம்',
  aboutTabWhy: 'ஏன் நாங்கள்',
  aboutTabLegal: 'சட்ட விவரம்',
  aboutTabOverviewMission: 'பற்றி & நோக்கம்',
  aboutTabWhyLegal: 'சிறப்பு & சட்டம்',
  aboutUsCardTitle: 'எங்களைப் பற்றி',
  aboutPlatformDesc: 'கணக்கு உருவாக்கமோ முன்பணமோ இல்லாமல், எளிய தொலைபேசி உறுதிப்படுத்தலுடன் வாணியம்பாடி இல்லங்களுக்கு நம்பகமான பிளம்பிங் மற்றும் எலக்ட்ரிக்கல் வல்லுநர்களை KindMate இணைக்கிறது.',
  aboutMissionTitle: 'எங்கள் நோக்கம்',
  aboutMissionBody: 'ஒவ்வொரு வீட்டிற்கும் அன்றாட பராமரிப்புப் பணிகளை எளிதாகவும், வெளிப்படையாகவும், நம்பகமாகவும் மாற்றுவதே எங்கள் நோக்கம் — விரைவான தொலைபேசி உதவி மற்றும் தகுந்த உள்ளூர் வல்லுநர்களுடன்.',
  aboutWhyTitle: 'ஏன் KindMate?',
  aboutWhy1: 'எளிதான சேவை பதிவு',
  aboutWhy2: 'வசதியான வாடிக்கையாளர் உதவி',
  aboutWhy3: 'நம்பகமான சேவை அனுபவம்',
  aboutWhy4: 'எளிய மற்றும் வெளிப்படையான நடைமுறை',
  aboutServingNote: 'கணக்கு உருவாக்கமோ ஆன்லைன் கட்டணமோ இல்லாமல் வாணியம்பாடி இல்லங்களுக்கு பிளம்பிங் மற்றும் எலக்ட்ரிக்கல் சேவை.',
  aboutLegalTitle: 'சட்ட மற்றும் தகவல் விவரங்கள்',
  aboutPolicyBooking: 'பதிவு மற்றும் ரத்து கொள்கை — நேரத்தை மாற்ற அல்லது ரத்து செய்ய உங்கள் booking எண்ணுடன் அழைக்கவும் அல்லது WhatsApp செய்யவும்.',
  footerRefund: 'ரத்து மற்றும் பணத் திரும்பப் பெறும் கொள்கை',

  // Legal pages & modals
  draftBanner: 'வரைவு (DRAFT) — வெளியீட்டிற்கு முன் வழக்கறிஞரால் சரிபார்க்கப்பட வேண்டும்.',
  backHome: 'முகப்புக்குத் திரும்பு',
  privacyTitle: 'தனியுரிமைக் கொள்கை (Privacy Policy)',
  privacyIntro: 'KindMate உங்கள் தனியுரிமையை மதிக்கிறது. வாணியம்பாடியில் உங்கள் வீட்டுச் சேவையை ஏற்பாடு செய்யத் தேவையான தகவல்களை மட்டுமே சேகரிக்கிறது.',
  privacySections: [
    {
      heading: '1. நாங்கள் சேகரிக்கும் தகவல்கள்',
      body: 'உங்கள் பெயர், மொபைல் எண், மாற்று எண் (விருப்பம்), முழு முகவரி, சேவை வகை, அவசர நிலை, பிரச்சனை விவரம், கூடுதல் குறிப்புகள், அதிகபட்சம் 3 புகைப்படங்கள், விரும்பும் தேதி மற்றும் நேரம், மொழி, மற்றும் சம்மதப் பதிவு ஆகியவற்றைப் பெறுகிறோம்.',
    },
    {
      heading: '2. எதற்காகப் பயன்படுத்துகிறோம்',
      body: 'உங்களைத் தொலைபேசியில் அழைத்துப் பிரச்சனையைப் புரிந்துகொண்டு, தகுந்த technician-ஐ ஏற்பாடு செய்து நேரத்தை உறுதி செய்ய மட்டுமே இந்தத் தகவல்கள் பயன்படுத்தப்படும்.',
    },
    {
      heading: '3. யார் பார்க்க முடியும்',
      body: 'அங்கீகரிக்கப்பட்ட KindMate குழுவினர் மட்டுமே உங்கள் விவரங்களையும் புகைப்படங்களையும் பார்க்க முடியும். வாடிக்கையாளர் தகவல்கள் பொதுவில் வெளியிடப்படாது.',
    },
    {
      heading: '4. புகைப்பட மற்றும் வரைபடப் பாதுகாப்பு',
      body: 'நீங்கள் பதிவேற்றும் புகைப்படங்கள் உங்கள் போனிலேயே சிறிய அளவாக மாற்றப்பட்டு, அவற்றில் உள்ள இடம் (GPS/EXIF) தகவல் நீக்கப்பட்ட பின்னரே அனுப்பப்படும். வரைபடத்தில் பின் வைக்கும்போது Google Maps சேவை பயன்படுத்தப்படுகிறது; "தற்போதைய இடத்தைப் பயன்படுத்து" என்பதை நீங்களே தட்டினால் மட்டுமே GPS இடம் எடுக்கப்படும்.',
    },
    {
      heading: '5. சேமிப்பு மற்றும் நீக்கம்',
      body: 'தகவல்கள் Google Sheets மற்றும் Google Drive-ல் பாதுகாப்பாகச் சேமிக்கப்படும். சேவை முடிந்த அல்லது ரத்தான {photoDays} நாட்களுக்குப் பிறகு புகைப்படங்கள் நீக்கப்படும். {dataDays} நாட்களுக்குப் பிறகு தனிப்பட்ட விவரங்கள் நீக்கப்படும்.',
    },
    {
      heading: '6. பணம் மற்றும் குக்கீகள் இல்லை',
      body: 'இந்த இணையதளத்தில் பணம் பெறப்படுவதில்லை. விளம்பர குக்கீகள் எதுவும் இல்லை. மொழி, தோற்றம் மற்றும் தற்காலிக படிவ விவரங்கள் மட்டுமே உங்கள் பிரவுசரில் சேமிக்கப்படும்.',
    },
    {
      heading: '7. திருத்தம், நீக்கம் மற்றும் புகார் தொடர்பு',
      body: 'உங்கள் தகவல்களை மாற்ற அல்லது நீக்க கீழே உள்ள எண் வழியாக அழைக்கலாம் அல்லது WhatsApp செய்யலாம். புகார் தொடர்பு: {grievanceName} — {grievanceContact}.',
    },
  ],

  termsTitle: 'விதிமுறைகள் மற்றும் நிபந்தனைகள் (Terms)',
  termsIntro: 'KindMate மூலம் சேவை கோரிக்கை அனுப்பும் முன் இந்த எளிய விதிமுறைகளைப் படிக்கவும்.',
  termsSections: [
    {
      heading: '1. கோரிக்கை மட்டுமே — உறுதிப்படுத்தலுக்கு உட்பட்டது',
      body: 'இந்தப் படிவத்தை அனுப்புவது ஒரு சேவை கோரிக்கை மட்டுமே. எங்கள் குழு அழைத்துப் பேசிய பின்னரே வருகை உறுதி செய்யப்படும்.',
    },
    {
      heading: '2. நேரம் மற்றும் கட்டணம்',
      body: 'நீங்கள் தேர்ந்தெடுக்கும் தேதியும் நேரமும் உங்கள் விருப்பம் மட்டுமே. வேலை தொடங்கும் முன் எங்கள் குழு அல்லது technician கட்டணத்தை உங்களிடம் தெரிவிப்பார்கள்.',
    },
    {
      heading: '3. ஆன்லைன் பணம் செலுத்தல் இல்லை',
      body: 'இந்த இணையதளம் மூலம் எந்தப் பணமும் வசூலிக்கப்படுவதில்லை.',
    },
    {
      heading: '4. சேவைப் பகுதி',
      body: 'தற்போது வாணியம்பாடி பகுதியில் சேவை அளிக்கப்படுகிறது. அருகிலுள்ள பகுதிகளுக்கு technician கிடைப்பதைப் பொறுத்து முடிவு செய்யப்படும்.',
    },
    {
      heading: '5. ரத்து செய்தல்',
      body: 'பதிவை ரத்து செய்ய அல்லது நேரத்தை மாற்ற உங்கள் booking எண்ணுடன் எங்களை அழைக்கவும் அல்லது WhatsApp செய்யவும்.',
    },
    {
      heading: '6. பொறுப்பு வரம்பு',
      body: 'KindMate வாடிக்கையாளர்களையும் உள்ளூர் தொழில்நுட்ப வல்லுநர்களையும் இணைக்கும் சேவை ஒருங்கிணைப்பாளர் ஆகும். தவிர்க்க முடியாத தாமதங்கள் அல்லது தவறான தகவல்களால் ஏற்படும் இழப்புகளுக்கு KindMate பொறுப்பாகாது.',
    },
  ],

  refundTitle: 'ரத்து மற்றும் பணத் திரும்பப் பெறும் கொள்கை',
  refundIntro: 'KindMate சேவை பதிவுகளை ரத்து செய்தல், நேரத்தை மாற்றுதல் மற்றும் கட்டண விதிகள்.',
  refundSections: [
    {
      heading: '1. பணிக்கு அனுப்பும் முன் இலவச ரத்து',
      body: 'KindMate இணையதளத்தில் பதிவு செய்யும்போது எந்தக் கட்டணமும் வசூலிக்கப்படுவதில்லை. Technician புறப்படுவதற்கு முன் எப்போது வேண்டுமானாலும் உங்கள் booking எண்ணுடன் அழைத்து அல்லது WhatsApp மூலம் இலவசமாக ரத்து செய்யலாம் அல்லது நேரத்தை மாற்றலாம்.',
    },
    {
      heading: '2. நேரடிப் பார்வை மற்றும் கட்டண முறை',
      body: 'இந்தத் தளத்தில் ஆன்லைன் கட்டணம் பெறப்படுவதில்லை. வேலை தொடங்குவதற்கு முன் மதிப்பீட்டுக் கட்டணம் தெளிவாகத் தெரிவிக்கப்படும்.',
    },
    {
      heading: '3. நேர மாற்றம்',
      body: 'வருகை நேரத்தை மாற்ற வேண்டுமானால் முன்கூட்டியே எங்கள் குழுவிடம் தெரிவித்தால் வசதியான வேறு நேரத்தை ஏற்பாடு செய்து தருவோம்.',
    },
    {
      heading: '4. உதவி மற்றும் தீர்வு',
      body: 'சேவை தரம் அல்லது கட்டணம் தொடர்பாக ஏதேனும் சந்தேகம் இருந்தால் 48 மணி நேரத்திற்குள் உங்கள் booking எண்ணுடன் அழைக்கவும் அல்லது WhatsApp செய்யவும்.',
    },
  ],
};

export type TranslationDict = typeof EN_STRINGS;

const DICTS: Record<Lang, TranslationDict> = {
  en: EN_STRINGS,
  ta: TA_STRINGS as unknown as TranslationDict,
};

export function getSavedLang(): Lang {
  const saved = safeLocalGet('km_lang');
  if (saved === 'en' || saved === 'ta') return saved;
  const nav = (navigator.language || '').toLowerCase();
  return nav.startsWith('ta') ? 'ta' : 'en';
}

export function saveLang(lang: Lang): void {
  safeLocalSet('km_lang', lang);
  document.documentElement.setAttribute('lang', lang);
}

export function t<K extends keyof TranslationDict>(
  lang: Lang,
  key: K,
  vars?: Record<string, string | number>
): TranslationDict[K] {
  const dict = DICTS[lang];
  const hasKey = Object.prototype.hasOwnProperty.call(dict, key);
  if (!hasKey && import.meta.env?.DEV) {
    console.warn(`[i18n] Missing translation key "${String(key)}" for language "${lang}"`);
  }
  const val = hasKey ? dict[key] : EN_STRINGS[key];
  if (typeof val === 'string' && vars) {
    let out: string = val;
    for (const [k, v] of Object.entries(vars)) {
      out = out.replaceAll(`{${k}}`, String(v));
    }
    return out as TranslationDict[K];
  }
  return val;
}

export function formatDisplayDate(isoDate: string, lang: Lang): string {
  const m = isoDate.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return isoDate;
  const date = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  try {
    return new Intl.DateTimeFormat(lang === 'ta' ? 'ta-IN' : 'en-IN', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
    }).format(date);
  } catch {
    return isoDate;
  }
}
