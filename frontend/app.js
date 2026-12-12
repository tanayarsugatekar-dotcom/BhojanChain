'use strict';
/* BhojanChain web app – vanilla JS, no build step. */

const API = (new URLSearchParams(location.search).get('api') || window.BHOJAN_API || '').replace(/\/$/, '') + '/api';
const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const store = {
  get(k, d) { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* private mode */ } },
  del(k) { try { localStorage.removeItem(k); } catch { /* ignore */ } },
};

const KIND = {
  MARKET_VENDOR: { label: 'Market vendor', icon: '🧺', donor: true },
  WEDDING_VENUE: { label: 'Wedding venue', icon: '💒', donor: true },
  RESTAURANT: { label: 'Restaurant / dhaba', icon: '🍽️', donor: true },
  NGO: { label: 'NGO / shelter', icon: '🤝', donor: false },
  INDIVIDUAL: { label: 'Person / family in need', icon: '🙏', donor: false },
};
const COPY = {
  en: {
    find: '🔎 Find food', share: '➕ Share food', activity: '📋 My activity',
    network: '🤝 Nearby network', ride: '🛵 Ride cost', guide: '⏳ Shelf-life guide',
    impact: '🌱 Our impact', location: 'Set location', notifications: 'Notifications',
    impactTitle: 'Food rescued, together', match: 'Best match', matchScore: 'Match score', checklist: 'Donor handling checklist',
    checklistNote: 'These are donor-reported checks, not a food-safety certification.',
    checklistComplete: '✓ Donor checklist recorded', checklistReview: '⚠ Handling checklist incomplete',
    checklistConfirmed: 'Donor reports intact packaging, clean handling and no visible spoilage.',
    checklistMissing: 'Some donor handling checks were not confirmed. Review carefully before accepting.',
    checklistDisclaimer: 'This screening is not a food-safety certification. Germs may not be visible.',
    impactCompleted: 'Completed pickups', impactPlates: 'Plate portions recorded',
    impactDonors: 'Donor accounts', impactReceivers: 'Receiver accounts',
    impactRescued: 'Completed food rescued', reportIssue: 'Report issue', ratePickup: 'Rate pickup',
    foodCondition: 'Food condition at handover', listingAccuracy: 'Listing accuracy',
    coordination: 'Pickup coordination', feedback: 'Thank you for sharing feedback.',
    foodAverage: 'Food condition', accuracyAverage: 'Listing accuracy',
    language: 'Change language', impactKicker: 'BELAGAVI FOOD RESCUE',
    impactIntro: 'Every number below comes from a pickup marked completed—not just a listing or reservation.',
    impactEmpty: 'No completed food pickups yet.',
    impactUnitNote: 'Quantities in kilograms, litres, and pieces are shown separately—not converted into meals or emissions.',
    impactTransparencyTitle: 'Transparent impact reporting',
    impactTransparencyBody: 'Only completed reservations count as rescued food. Portion totals represent listings measured in plates; other units are not converted because portion sizes vary.',
    plateNote: 'Plate portions are counted as listed; other units are not converted.',
    notificationIntro: 'Browser alerts work while BhojanChain is open. Background push requires a push service.',
    enableAlerts: 'Enable browser alerts', alertsEnabled: 'Browser alerts enabled',
    viewNearbyFood: 'View nearby food', markRead: 'Mark read', allCaughtUp: 'You are all caught up.',
    newFoodTitle: 'New surplus food nearby', newFoodBody: 'New surplus food is available near your location.',
    reservationTitle: 'Food reserved', reservationBody: 'A receiver reserved food from your listing.',
    confirmedTitle: 'Reservation confirmed', confirmedBody: 'The donor confirmed your food reservation.',
    pickedTitle: 'Food marked as picked up', pickedBody: 'The donor marked the reservation as picked up.',
    completedTitle: 'Pickup completed', completedBody: 'The receiver marked the pickup as completed.',
    cancelledTitle: 'Reservation cancelled', cancelledBody: 'The other participant cancelled the reservation.',
    windowOpen: '🟢 Guidance window open', pickupSoon: '🟡 Plan pickup soon',
    windowClosing: '🔴 Pickup window closing', windowExpired: '⚫ Guidance expired',
    requestedAmount: 'Amount needed (optional)', matchUnit: 'Unit',
    pickupCapacity: 'Max pickup load (kg, optional)', applyMatch: 'Update recommendations',
    estimatedLoad: 'Estimated full-listing load',
    matchDisclosure: 'Scores weigh distance (35%), pickup-window urgency (25%), free status (10%), requested quantity (20%), and stated load capacity (10%). Load conversions are rough estimates; capacity and safety are not verified.',
  },
  kn: {
    find: '🔎 ಆಹಾರ ಹುಡುಕಿ', share: '➕ ಆಹಾರ ಹಂಚಿ', activity: '📋 ನನ್ನ ಚಟುವಟಿಕೆ',
    network: '🤝 ಹತ್ತಿರದ ಜಾಲ', ride: '🛵 ಪ್ರಯಾಣ ವೆಚ್ಚ', guide: '⏳ ಆಹಾರದ ಅವಧಿ',
    impact: '🌱 ನಮ್ಮ ಪ್ರಭಾವ', location: 'ಸ್ಥಳ ಆಯ್ಕೆ', notifications: 'ಅಧಿಸೂಚನೆಗಳು',
    impactTitle: 'ಒಟ್ಟಾಗಿ ಆಹಾರ ಉಳಿಸೋಣ', match: 'ಉತ್ತಮ ಹೊಂದಾಣಿಕೆ', matchScore: 'ಹೊಂದಾಣಿಕೆ ಅಂಕ', checklist: 'ದಾನಿಯ ಆಹಾರ ನಿರ್ವಹಣಾ ಪರಿಶೀಲನೆ',
    checklistNote: 'ಇವು ದಾನಿ ನೀಡಿದ ಮಾಹಿತಿಗಳು ಮಾತ್ರ; ಆಹಾರ ಸುರಕ್ಷತಾ ಪ್ರಮಾಣಪತ್ರವಲ್ಲ.',
    checklistComplete: '✓ ದಾನಿಯ ಪರಿಶೀಲನಾ ಪಟ್ಟಿ ದಾಖಲಾಗಿದೆ', checklistReview: '⚠ ನಿರ್ವಹಣಾ ಪರಿಶೀಲನೆ ಅಪೂರ್ಣ',
    checklistConfirmed: 'ಪ್ಯಾಕಿಂಗ್ ಅಖಂಡವಾಗಿದೆ, ಸ್ವಚ್ಛವಾಗಿ ನಿರ್ವಹಿಸಲಾಗಿದೆ ಮತ್ತು ಗೋಚರಿಸುವ ಹಾಳಾಗುವಿಕೆ ಇಲ್ಲವೆಂದು ದಾನಿ ತಿಳಿಸಿದ್ದಾರೆ.',
    checklistMissing: 'ಕೆಲವು ನಿರ್ವಹಣಾ ಅಂಶಗಳನ್ನು ದೃಢಪಡಿಸಲಾಗಿಲ್ಲ. ಸ್ವೀಕರಿಸುವ ಮೊದಲು ಎಚ್ಚರಿಕೆಯಿಂದ ಪರಿಶೀಲಿಸಿ.',
    checklistDisclaimer: 'ಈ ಪರಿಶೀಲನೆ ಆಹಾರ ಸುರಕ್ಷತಾ ಪ್ರಮಾಣಪತ್ರವಲ್ಲ. ಸೂಕ್ಷ್ಮಾಣುಗಳು ಕಾಣಿಸದಿರಬಹುದು.',
    impactCompleted: 'ಪೂರ್ಣಗೊಂಡ ಆಹಾರ ಪಿಕಪ್‌ಗಳು', impactPlates: 'ದಾಖಲಾದ ತಟ್ಟೆ-ಪೋಷಣೆಗಳು',
    impactDonors: 'ದಾನಿ ಖಾತೆಗಳು', impactReceivers: 'ಸ್ವೀಕರಿಸುವವರ ಖಾತೆಗಳು',
    impactRescued: 'ಪೂರ್ಣಗೊಂಡ ಪಿಕಪ್‌ಗಳಲ್ಲಿ ಉಳಿಸಿದ ಆಹಾರ', reportIssue: 'ಸಮಸ್ಯೆ ವರದಿ', ratePickup: 'ಪಿಕಪ್‌ಗೆ ರೇಟಿಂಗ್ ನೀಡಿ',
    foodCondition: 'ಹಸ್ತಾಂತರದ ಸಮಯದ ಆಹಾರದ ಸ್ಥಿತಿ', listingAccuracy: 'ಪಟ್ಟಿಯ ಮಾಹಿತಿಯ ನಿಖರತೆ',
    coordination: 'ಪಿಕಪ್ ಸಮನ್ವಯ', feedback: 'ಪ್ರತಿಕ್ರಿಯೆ ಹಂಚಿಕೊಂಡಿದ್ದಕ್ಕೆ ಧನ್ಯವಾದಗಳು.',
    foodAverage: 'ಆಹಾರದ ಸ್ಥಿತಿ', accuracyAverage: 'ಪಟ್ಟಿಯ ನಿಖರತೆ',
    language: 'ಭಾಷೆ ಬದಲಿಸಿ', impactKicker: 'ಬೆಳಗಾವಿ ಆಹಾರ ರಕ್ಷಣೆ',
    impactIntro: 'ಕೆಳಗಿನ ಅಂಕಿಅಂಶಗಳು ಪೂರ್ಣಗೊಂಡ ಪಿಕಪ್‌ಗಳನ್ನು ಮಾತ್ರ ಎಣಿಸುತ್ತವೆ; ಪಟ್ಟಿಗಳು ಅಥವಾ ಕಾಯ್ದಿರಿಸುವಿಕೆಗಳನ್ನಲ್ಲ.',
    impactEmpty: 'ಇನ್ನೂ ಪೂರ್ಣಗೊಂಡ ಆಹಾರ ಪಿಕಪ್‌ಗಳಿಲ್ಲ.',
    impactUnitNote: 'ಕೆ.ಜಿ., ಲೀಟರ್ ಮತ್ತು ತುಂಡುಗಳ ಪ್ರಮಾಣವನ್ನು ಪ್ರತ್ಯೇಕವಾಗಿ ತೋರಿಸಲಾಗಿದೆ; ಊಟ ಅಥವಾ ಹೊರಸೂಸುವಿಕೆಗೆ ಪರಿವರ್ತಿಸಿಲ್ಲ.',
    impactTransparencyTitle: 'ಪಾರದರ್ಶಕ ಪ್ರಭಾವ ವರದಿ',
    impactTransparencyBody: 'ಪೂರ್ಣಗೊಂಡ ಕಾಯ್ದಿರಿಸುವಿಕೆಗಳನ್ನಷ್ಟೇ ಉಳಿಸಿದ ಆಹಾರವೆಂದು ಎಣಿಸುತ್ತೇವೆ. ತಟ್ಟೆಗಳಲ್ಲಿ ದಾಖಲಾದ ಪ್ರಮಾಣ ಮಾತ್ರ ತಟ್ಟೆ-ಪೋಷಣೆ; ಇತರ ಘಟಕಗಳನ್ನು ಊಟವೆಂದು ಪರಿವರ್ತಿಸುವುದಿಲ್ಲ.',
    plateNote: 'ಪಟ್ಟಿಯಲ್ಲಿ ತಟ್ಟೆಗಳಾಗಿ ದಾಖಲಿಸಿದ ಪ್ರಮಾಣವನ್ನಷ್ಟೇ ತಟ್ಟೆ-ಪೋಷಣೆ ಎಂದು ಎಣಿಸುತ್ತೇವೆ.',
    notificationIntro: 'BhojanChain ತೆರೆದಿರುವಾಗ ಬ್ರೌಸರ್ ಎಚ್ಚರಿಕೆಗಳು ಬರುತ್ತವೆ. ಹಿನ್ನೆಲೆ ಪುಷ್‌ಗೆ ಪ್ರತ್ಯೇಕ ಸೇವೆ ಅಗತ್ಯ.',
    enableAlerts: 'ಬ್ರೌಸರ್ ಎಚ್ಚರಿಕೆಗಳನ್ನು ಸಕ್ರಿಯಗೊಳಿಸಿ', alertsEnabled: 'ಬ್ರೌಸರ್ ಎಚ್ಚರಿಕೆಗಳು ಸಕ್ರಿಯ',
    viewNearbyFood: 'ಹತ್ತಿರದ ಆಹಾರ ನೋಡಿ', markRead: 'ಓದಲಾಗಿದೆ ಎಂದು ಗುರುತಿಸಿ', allCaughtUp: 'ಹೊಸ ಅಧಿಸೂಚನೆಗಳಿಲ್ಲ.',
    newFoodTitle: 'ಹತ್ತಿರ ಹೆಚ್ಚುವರಿ ಆಹಾರ ಲಭ್ಯ', newFoodBody: 'ನಿಮ್ಮ ಪ್ರದೇಶದ ಬಳಿ ಹೊಸ ಆಹಾರ ಪಟ್ಟಿ ಲಭ್ಯವಿದೆ.',
    reservationTitle: 'ಆಹಾರ ಕಾಯ್ದಿರಿಸಲಾಗಿದೆ', reservationBody: 'ಸ್ವೀಕರಿಸುವವರು ನಿಮ್ಮ ಪಟ್ಟಿಯ ಆಹಾರ ಕಾಯ್ದಿರಿಸಿದ್ದಾರೆ.',
    confirmedTitle: 'ಕಾಯ್ದಿರಿಸುವಿಕೆ ದೃಢವಾಗಿದೆ', confirmedBody: 'ದಾನಿ ನಿಮ್ಮ ಆಹಾರ ಕಾಯ್ದಿರಿಸುವಿಕೆಯನ್ನು ದೃಢಪಡಿಸಿದ್ದಾರೆ.',
    pickedTitle: 'ಆಹಾರ ಪಿಕಪ್ ಎಂದು ಗುರುತಿಸಲಾಗಿದೆ', pickedBody: 'ದಾನಿ ಕಾಯ್ದಿರಿಸುವಿಕೆಯನ್ನು ಪಿಕಪ್ ಎಂದು ಗುರುತಿಸಿದ್ದಾರೆ.',
    completedTitle: 'ಪಿಕಪ್ ಪೂರ್ಣಗೊಂಡಿದೆ', completedBody: 'ಸ್ವೀಕರಿಸುವವರು ಪಿಕಪ್ ಪೂರ್ಣಗೊಂಡಿದೆ ಎಂದು ಗುರುತಿಸಿದ್ದಾರೆ.',
    cancelledTitle: 'ಕಾಯ್ದಿರಿಸುವಿಕೆ ರದ್ದಾಗಿದೆ', cancelledBody: 'ಇನ್ನೊಬ್ಬ ಭಾಗವಹಿಸಿದವರು ಕಾಯ್ದಿರಿಸುವಿಕೆಯನ್ನು ರದ್ದುಗೊಳಿಸಿದ್ದಾರೆ.',
    windowOpen: '🟢 ಮಾರ್ಗದರ್ಶಿ ಅವಧಿ ಚಾಲ್ತಿಯಲ್ಲಿದೆ', pickupSoon: '🟡 ಪಿಕಪ್ ಬೇಗ ಯೋಜಿಸಿ',
    windowClosing: '🔴 ಪಿಕಪ್ ಅವಧಿ ಮುಗಿಯುತ್ತಿದೆ', windowExpired: '⚫ ಮಾರ್ಗದರ್ಶಿ ಅವಧಿ ಮುಗಿದಿದೆ',
    requestedAmount: 'ಬೇಕಾದ ಪ್ರಮಾಣ (ಐಚ್ಛಿಕ)', matchUnit: 'ಘಟಕ',
    pickupCapacity: 'ಗರಿಷ್ಠ ಪಿಕಪ್ ತೂಕ (ಕೆ.ಜಿ., ಐಚ್ಛಿಕ)', applyMatch: 'ಶಿಫಾರಸುಗಳನ್ನು ನವೀಕರಿಸಿ',
    estimatedLoad: 'ಪೂರ್ಣ ಪಟ್ಟಿಯ ಅಂದಾಜು ತೂಕ',
    matchDisclosure: 'ಅಂಕಗಳಲ್ಲಿ ದೂರ (35%), ಪಿಕಪ್ ಅವಧಿಯ ತುರ್ತು (25%), ಉಚಿತ ಸ್ಥಿತಿ (10%), ಬೇಕಾದ ಪ್ರಮಾಣ (20%) ಮತ್ತು ತಿಳಿಸಿದ ಸಾಗಣೆ ಸಾಮರ್ಥ್ಯ (10%) ಸೇರಿವೆ. ತೂಕದ ಪರಿವರ್ತನೆ ಅಂದಾಜು ಮಾತ್ರ; ಸಾಮರ್ಥ್ಯ ಮತ್ತು ಆಹಾರ ಸುರಕ್ಷತೆ ಪರಿಶೀಲಿತವಲ್ಲ.',
  },
  hi: {
    find: '🔎 भोजन खोजें', share: '➕ भोजन साझा करें', activity: '📋 मेरी गतिविधि',
    network: '🤝 आस-पास का नेटवर्क', ride: '🛵 यात्रा लागत', guide: '⏳ उपयोग-अवधि मार्गदर्शिका',
    impact: '🌱 हमारा प्रभाव', location: 'स्थान चुनें', notifications: 'सूचनाएँ',
    impactTitle: 'मिलकर भोजन बचाएँ', match: 'सर्वोत्तम मिलान', matchScore: 'मिलान अंक', checklist: 'दाता की भोजन-देखभाल सूची',
    checklistNote: 'ये दाता द्वारा बताई गई जाँच हैं, खाद्य-सुरक्षा प्रमाणपत्र नहीं।',
    checklistComplete: '✓ दाता की जाँच सूची दर्ज है', checklistReview: '⚠ भोजन-देखभाल जाँच अधूरी',
    checklistConfirmed: 'दाता के अनुसार पैकेजिंग सही है, भोजन स्वच्छता से संभाला गया और खराब होने के संकेत नहीं हैं।',
    checklistMissing: 'कुछ देखभाल जाँच की पुष्टि नहीं हुई। स्वीकार करने से पहले सावधानी से जाँचें।',
    checklistDisclaimer: 'यह जाँच खाद्य-सुरक्षा प्रमाणपत्र नहीं है। रोगाणु दिखाई नहीं दे सकते।',
    impactCompleted: 'पूरी हुई पिकअप', impactPlates: 'दर्ज थाली-परिमाण',
    impactDonors: 'दाता खाते', impactReceivers: 'प्राप्तकर्ता खाते',
    impactRescued: 'पूरी पिकअप से बचाया गया भोजन', reportIssue: 'समस्या बताएँ', ratePickup: 'पिकअप को रेट करें',
    foodCondition: 'सौंपते समय भोजन की स्थिति', listingAccuracy: 'सूची की सटीकता',
    coordination: 'पिकअप समन्वय', feedback: 'प्रतिक्रिया साझा करने के लिए धन्यवाद।',
    foodAverage: 'भोजन की स्थिति', accuracyAverage: 'सूची की सटीकता',
    language: 'भाषा चुनें', impactKicker: 'बेलगावी भोजन बचाव',
    impactIntro: 'नीचे के आँकड़े केवल पूरी हुई पिकअप गिनते हैं—सूचियाँ या आरक्षण नहीं।',
    impactEmpty: 'अभी तक कोई भोजन पिकअप पूरी नहीं हुई।',
    impactUnitNote: 'किलोग्राम, लीटर और नग अलग दिखाए जाते हैं; इन्हें भोजन या उत्सर्जन में नहीं बदला जाता।',
    impactTransparencyTitle: 'पारदर्शी प्रभाव रिपोर्ट',
    impactTransparencyBody: 'केवल पूरी हुई आरक्षण को बचाया गया भोजन माना जाता है। थाली की संख्या केवल थाली में दर्ज मात्रा को गिनती है; अन्य इकाइयाँ भोजन में नहीं बदली जातीं क्योंकि हिस्से अलग-अलग होते हैं।',
    plateNote: 'थाली के हिस्से सूची में दर्ज मात्रा के अनुसार गिने जाते हैं; अन्य इकाइयाँ परिवर्तित नहीं की जातीं।',
    notificationIntro: 'ब्राउज़र अलर्ट तभी आते हैं जब BhojanChain खुला हो। बैकग्राउंड पुश के लिए अलग सेवा चाहिए।',
    enableAlerts: 'ब्राउज़र अलर्ट चालू करें', alertsEnabled: 'ब्राउज़र अलर्ट चालू हैं',
    viewNearbyFood: 'आस-पास का भोजन देखें', markRead: 'पढ़ा हुआ चिह्नित करें', allCaughtUp: 'आपकी सभी सूचनाएँ देख ली गई हैं।',
    newFoodTitle: 'पास में अतिरिक्त भोजन उपलब्ध', newFoodBody: 'आपके स्थान के पास अतिरिक्त भोजन उपलब्ध है।',
    reservationTitle: 'भोजन आरक्षित', reservationBody: 'एक प्राप्तकर्ता ने आपकी सूची से भोजन आरक्षित किया।',
    confirmedTitle: 'आरक्षण की पुष्टि हुई', confirmedBody: 'दाता ने आपके भोजन आरक्षण की पुष्टि की।',
    pickedTitle: 'भोजन पिकअप के रूप में दर्ज', pickedBody: 'दाता ने आरक्षण को पिकअप के रूप में दर्ज किया।',
    completedTitle: 'पिकअप पूरी हुई', completedBody: 'प्राप्तकर्ता ने पिकअप पूरी होने की पुष्टि की।',
    cancelledTitle: 'आरक्षण रद्द', cancelledBody: 'दूसरे सहभागी ने आरक्षण रद्द किया।',
    windowOpen: '🟢 मार्गदर्शन अवधि चालू', pickupSoon: '🟡 पिकअप जल्द तय करें',
    windowClosing: '🔴 पिकअप अवधि समाप्त होने वाली है', windowExpired: '⚫ मार्गदर्शन अवधि समाप्त',
    requestedAmount: 'आवश्यक मात्रा (वैकल्पिक)', matchUnit: 'इकाई',
    pickupCapacity: 'अधिकतम पिकअप भार (किग्रा, वैकल्पिक)', applyMatch: 'सुझाव अपडेट करें',
    estimatedLoad: 'पूरी सूची का अनुमानित भार',
    matchDisclosure: 'अंक दूरी (35%), पिकअप समय की तात्कालिकता (25%), निःशुल्क स्थिति (10%), आवश्यक मात्रा (20%) और बताए गए भार (10%) पर आधारित हैं। भार परिवर्तन अनुमानित है; क्षमता और सुरक्षा सत्यापित नहीं हैं।',
  },
  mr: {
    find: '🔎 अन्न शोधा', share: '➕ अन्न वाटा', activity: '📋 माझी हालचाल',
    network: '🤝 जवळचे जाळे', ride: '🛵 प्रवास खर्च', guide: '⏳ वापर-अवधी मार्गदर्शक',
    impact: '🌱 आपला प्रभाव', location: 'ठिकाण निवडा', notifications: 'सूचना',
    impactTitle: 'एकत्रितपणे अन्न वाचवूया', match: 'सर्वोत्तम जुळणी', matchScore: 'जुळणी गुण', checklist: 'दाता अन्न-हाताळणी तपासणी',
    checklistNote: 'या दात्याने नोंदवलेल्या तपासण्या आहेत; अन्न-सुरक्षा प्रमाणपत्र नाही.',
    checklistComplete: '✓ दात्याची तपासणी नोंदवली', checklistReview: '⚠ हाताळणी तपासणी अपूर्ण',
    checklistConfirmed: 'दात्याच्या मते पॅकेजिंग अखंड आहे, स्वच्छ हाताळणी झाली आणि दिसणारी नासाडी नाही.',
    checklistMissing: 'काही हाताळणी तपासण्यांची खात्री झालेली नाही. स्वीकारण्यापूर्वी काळजीपूर्वक तपासा.',
    checklistDisclaimer: 'ही तपासणी अन्न-सुरक्षा प्रमाणपत्र नाही. जंतू दिसतीलच असे नाही.',
    impactCompleted: 'पूर्ण झालेल्या पिकअप', impactPlates: 'नोंदवलेली ताटातील प्रमाणे',
    impactDonors: 'दाता खाती', impactReceivers: 'अन्न-स्वीकारकर्ता खाती',
    impactRescued: 'पूर्ण पिकअपमधून वाचवलेले अन्न', reportIssue: 'समस्या नोंदवा', ratePickup: 'पिकअपला रेटिंग द्या',
    foodCondition: 'हस्तांतरणावेळची अन्नाची स्थिती', listingAccuracy: 'यादीची अचूकता',
    coordination: 'पिकअप समन्वय', feedback: 'अभिप्राय दिल्याबद्दल धन्यवाद.',
    foodAverage: 'अन्नाची स्थिती', accuracyAverage: 'यादीची अचूकता',
    language: 'भाषा निवडा', impactKicker: 'बेळगाव अन्न बचाव',
    impactIntro: 'खालील प्रत्येक आकडा पूर्ण झालेल्या पिकअपमधून आहे—फक्त यादी किंवा आरक्षणातून नाही.',
    impactEmpty: 'अद्याप अन्नाचा कोणताही पिकअप पूर्ण झालेला नाही.',
    impactUnitNote: 'किलोग्रॅम, लिटर आणि नग स्वतंत्र दाखवले आहेत; त्यांचे जेवण किंवा उत्सर्जनात रूपांतर केलेले नाही.',
    impactTransparencyTitle: 'पारदर्शक प्रभाव अहवाल',
    impactTransparencyBody: 'फक्त पूर्ण झालेली आरक्षणे वाचवलेले अन्न म्हणून मोजली जातात. ताटातील प्रमाण फक्त ताटात नोंदवलेली संख्या मोजते; भागांचे आकार बदलतात म्हणून इतर एककांचे जेवणात रूपांतर केले जात नाही.',
    plateNote: 'ताटातील प्रमाण यादीत नमूद केल्याप्रमाणे मोजले जाते; इतर एककांचे रूपांतर होत नाही.',
    notificationIntro: 'BhojanChain उघडे असताना ब्राउझर सूचना येतात. पार्श्वभूमी पुशसाठी स्वतंत्र सेवा आवश्यक आहे.',
    enableAlerts: 'ब्राउझर सूचना सुरू करा', alertsEnabled: 'ब्राउझर सूचना सुरू आहेत',
    viewNearbyFood: 'जवळचे अन्न पहा', markRead: 'वाचले असे चिन्हांकित करा', allCaughtUp: 'तुमच्या सर्व सूचना पाहून झाल्या आहेत.',
    newFoodTitle: 'जवळ अतिरिक्त अन्न उपलब्ध', newFoodBody: 'तुमच्या ठिकाणाजवळ अतिरिक्त अन्न उपलब्ध आहे.',
    reservationTitle: 'अन्न आरक्षित झाले', reservationBody: 'एका स्वीकारकर्त्याने तुमच्या यादीतील अन्न आरक्षित केले.',
    confirmedTitle: 'आरक्षण निश्चित झाले', confirmedBody: 'दात्याने तुमचे अन्न आरक्षण निश्चित केले.',
    pickedTitle: 'अन्न पिकअप म्हणून नोंदले', pickedBody: 'दात्याने आरक्षण पिकअप म्हणून नोंदवले.',
    completedTitle: 'पिकअप पूर्ण झाले', completedBody: 'स्वीकारकर्त्याने पिकअप पूर्ण झाल्याचे नोंदवले.',
    cancelledTitle: 'आरक्षण रद्द झाले', cancelledBody: 'दुसऱ्या सहभागीने आरक्षण रद्द केले.',
    windowOpen: '🟢 मार्गदर्शन कालावधी सुरू', pickupSoon: '🟡 पिकअप लवकर ठरवा',
    windowClosing: '🔴 पिकअपची मुदत संपत आहे', windowExpired: '⚫ मार्गदर्शन कालावधी संपला',
    requestedAmount: 'हवी असलेली मात्रा (ऐच्छिक)', matchUnit: 'एकक',
    pickupCapacity: 'कमाल पिकअप वजन (किलो, ऐच्छिक)', applyMatch: 'शिफारसी अद्ययावत करा',
    estimatedLoad: 'पूर्ण यादीचे अंदाजे वजन',
    matchDisclosure: 'गुणांमध्ये अंतर (35%), पिकअप वेळेची निकड (25%), मोफत स्थिती (10%), हवी असलेली मात्रा (20%) आणि नमूद केलेली भारक्षमता (10%) विचारात घेतली आहे. वजन रूपांतरण अंदाजे आहे; क्षमता व सुरक्षितता तपासलेली नाही.',
  },
};

const S = {
  catalog: null,
  areas: [],
  ride: { from: '', to: '', kg: 20 },
  me: store.get('bc_me', null),
  admin: store.get('bc_admin', null),
  language: ['en', 'kn', 'hi', 'mr'].includes(store.get('bc_language', 'en')) ? store.get('bc_language', 'en') : 'en',
  theme: store.get('bc_theme', null),
  loc: store.get('bc_loc', null),
  tab: 'find',
  f: { radius: 10, group: '', veg: false, free: false, sort: 'auto' },
  matchPrefs: store.get('bc_match_prefs', { quantity: '', unit: 'plates', capacityKg: '' }),
  net: { kind: '', radius: 15 },
  routeSelection: [],
  notificationCount: 0,
  notificationItems: [],
  notificationsInitialized: false,
  seenNotifications: new Set(),
  notificationError: '',
  offlineListings: false,
};
const t = key => COPY[S.language]?.[key] || COPY.en[key] || key;
const UI_PHRASES = {
  kn: {
    'Surplus food in Belagavi → people who need it': 'ಬೆಳಗಾವಿಯ ಹೆಚ್ಚುವರಿ ಆಹಾರ → ಅಗತ್ಯವಿರುವವರಿಗೆ',
    'Sign up': 'ನೋಂದಣಿ', 'Log in / Sign up': 'ಲಾಗಿನ್ / ನೋಂದಣಿ', 'Your profile': 'ನಿಮ್ಮ ಪ್ರೊಫೈಲ್',
    'Choose language': 'ಭಾಷೆ ಆಯ್ಕೆಮಾಡಿ', 'Find food': 'ಆಹಾರ ಹುಡುಕಿ', 'Share food': 'ಆಹಾರ ಹಂಚಿ',
    'My activity': 'ನನ್ನ ಚಟುವಟಿಕೆ', 'Nearby network': 'ಹತ್ತಿರದ ಜಾಲ', 'Ride cost': 'ಪ್ರಯಾಣ ವೆಚ್ಚ',
    'Shelf-life guide': 'ಆಹಾರದ ಅವಧಿ ಮಾರ್ಗದರ್ಶಿ', 'Our impact': 'ನಮ್ಮ ಪ್ರಭಾವ',
    'Rescue food. Nourish communities.': 'ಆಹಾರ ಉಳಿಸಿ. ಸಮುದಾಯವನ್ನು ಪೋಷಿಸಿ.',
    'Loading…': 'ಲೋಡ್ ಆಗುತ್ತಿದೆ…', 'Set your location': 'ನಿಮ್ಮ ಸ್ಥಳವನ್ನು ಆಯ್ಕೆಮಾಡಿ',
    'Set location': 'ಸ್ಥಳ ಆಯ್ಕೆ', 'All food': 'ಎಲ್ಲಾ ಆಹಾರ', 'Cooked': 'ಬೇಯಿಸಿದ ಆಹಾರ',
    'Raw / groceries': 'ಹಸಿ ಆಹಾರ / ದಿನಸಿ', 'Best match': 'ಉತ್ತಮ ಹೊಂದಾಣಿಕೆ',
    'Nearest first': 'ಹತ್ತಿರದವು ಮೊದಲು', 'Expiring soonest': 'ಮೊದಲು ಅವಧಿ ಮುಗಿಯುವವು',
    'Veg only': 'ಸಸ್ಯಾಹಾರ ಮಾತ್ರ', 'Free only': 'ಉಚಿತ ಮಾತ್ರ', 'Within 2 km': '2 ಕಿ.ಮೀ. ಒಳಗೆ',
    'Within 5 km': '5 ಕಿ.ಮೀ. ಒಳಗೆ', 'Within 10 km': '10 ಕಿ.ಮೀ. ಒಳಗೆ',
    'Within 25 km': '25 ಕಿ.ಮೀ. ಒಳಗೆ', 'Within 50 km': '50 ಕಿ.ಮೀ. ಒಳಗೆ',
    'New donor': 'ಹೊಸ ದಾನಿ', 'Raw': 'ಹಸಿ ಆಹಾರ', 'Veg': 'ಸಸ್ಯಾಹಾರ', 'Non-veg': 'ಮಾಂಸಾಹಾರ',
    'Reserve free': 'ಉಚಿತವಾಗಿ ಕಾಯ್ದಿರಿಸಿ', 'Reserve': 'ಕಾಯ್ದಿರಿಸಿ', 'Report issue': 'ಸಮಸ್ಯೆ ವರದಿ',
    'Add pickup': 'ಪಿಕಪ್ ಸೇರಿಸಿ', 'Clear': 'ತೆರವುಗೊಳಿಸಿ', 'Optimize route': 'ಮಾರ್ಗವನ್ನು ಉತ್ತಮಗೊಳಿಸಿ',
    'Plan multiple pickups': 'ಹಲವು ಪಿಕಪ್‌ಗಳನ್ನು ಯೋಜಿಸಿ',
    'Select up to eight locations; the route returns to your saved NGO address.': 'ಎಂಟು ಸ್ಥಳಗಳವರೆಗೆ ಆಯ್ಕೆಮಾಡಿ; ಮಾರ್ಗವು ನಿಮ್ಮ NGO ವಿಳಾಸಕ್ಕೆ ಮರಳುತ್ತದೆ.',
    'Nothing here right now': 'ಈಗ ಇಲ್ಲಿ ಏನೂ ಇಲ್ಲ', 'No surplus food listed': 'ಹೆಚ್ಚುವರಿ ಆಹಾರ ಪಟ್ಟಿ ಇಲ್ಲ',
    'Cancel': 'ರದ್ದುಮಾಡಿ', 'Close': 'ಮುಚ್ಚಿ', 'Done': 'ಮುಗಿದಿದೆ', 'Save changes': 'ಬದಲಾವಣೆಗಳನ್ನು ಉಳಿಸಿ',
    'Create profile': 'ಪ್ರೊಫೈಲ್ ರಚಿಸಿ', 'Log in': 'ಲಾಗಿನ್', 'Password': 'ಪಾಸ್‌ವರ್ಡ್',
    'Name': 'ಹೆಸರು', 'Mobile number': 'ಮೊಬೈಲ್ ಸಂಖ್ಯೆ', 'Area of Belagavi': 'ಬೆಳಗಾವಿ ಪ್ರದೇಶ',
    'Address (optional)': 'ವಿಳಾಸ (ಐಚ್ಛಿಕ)', 'Food type': 'ಆಹಾರದ ಪ್ರಕಾರ', 'Title': 'ಶೀರ್ಷಿಕೆ',
    'Details': 'ವಿವರಗಳು', 'Unit': 'ಘಟಕ', 'Storage': 'ಸಂಗ್ರಹಣೆ', 'Vegetarian': 'ಸಸ್ಯಾಹಾರಿ',
    'Give it away for free': 'ಉಚಿತವಾಗಿ ನೀಡಿ', 'Share surplus food': 'ಹೆಚ್ಚುವರಿ ಆಹಾರ ಹಂಚಿ',
    'My reservations': 'ನನ್ನ ಕಾಯ್ದಿರಿಸುವಿಕೆಗಳು', 'Incoming reservations': 'ಬಂದ ಕಾಯ್ದಿರಿಸುವಿಕೆಗಳು',
    'Confirm reservation': 'ಕಾಯ್ದಿರಿಸುವಿಕೆಯನ್ನು ದೃಢೀಕರಿಸಿ', 'Mark as picked up': 'ಪಿಕಪ್ ಆಗಿದೆ ಎಂದು ಗುರುತಿಸಿ',
    'Mark completed': 'ಪೂರ್ಣವಾಗಿದೆ ಎಂದು ಗುರುತಿಸಿ', 'Reservation confirmed.': 'ಕಾಯ್ದಿರಿಸುವಿಕೆ ದೃಢವಾಗಿದೆ.',
    'Account management': 'ಖಾತೆ ನಿರ್ವಹಣೆ', 'Reset password': 'ಪಾಸ್‌ವರ್ಡ್ ಮರುಹೊಂದಿಸಿ',
    'Delete account': 'ಖಾತೆ ಅಳಿಸಿ', 'Mark reviewed': 'ಪರಿಶೀಲಿಸಲಾಗಿದೆ ಎಂದು ಗುರುತಿಸಿ',
    'Safety and trust reports': 'ಸುರಕ್ಷತೆ ಮತ್ತು ನಂಬಿಕೆ ವರದಿಗಳು', 'Daily report snapshots': 'ದೈನಂದಿನ ವರದಿ ಪ್ರತಿಗಳು',
    'Report range': 'ವರದಿ ಅವಧಿ', 'Daily · 30 days': 'ದೈನಂದಿನ · 30 ದಿನಗಳು',
    'Weekly · 12 weeks': 'ವಾರದ · 12 ವಾರಗಳು', 'Monthly · 12 months': 'ಮಾಸಿಕ · 12 ತಿಂಗಳುಗಳು',
    'Yearly · 5 years': 'ವಾರ್ಷಿಕ · 5 ವರ್ಷಗಳು', 'Export analytics CSV': 'ವಿಶ್ಲೇಷಣೆ CSV ರಫ್ತು',
    'Download daily PDF': 'ದೈನಂದಿನ PDF ಡೌನ್‌ಲೋಡ್ ಮಾಡಿ', 'Download daily CSV': 'ದೈನಂದಿನ CSV ಡೌನ್‌ಲೋಡ್ ಮಾಡಿ',
    'Total donors': 'ಒಟ್ಟು ದಾನಿಗಳು', 'Total NGOs': 'ಒಟ್ಟು NGOಗಳು', 'Total listings': 'ಒಟ್ಟು ಪಟ್ಟಿಗಳು',
    'Completed reservations': 'ಪೂರ್ಣಗೊಂಡ ಕಾಯ್ದಿರಿಸುವಿಕೆಗಳು', 'Rescued food by type and unit': 'ಪ್ರಕಾರ ಮತ್ತು ಘಟಕದಂತೆ ಉಳಿಸಿದ ಆಹಾರ',
    'Food': 'ಆಹಾರ', 'No completed reservations recorded yet.': 'ಇನ್ನೂ ಪೂರ್ಣಗೊಂಡ ಕಾಯ್ದಿರಿಸುವಿಕೆಗಳಿಲ್ಲ.',
    'Join BhojanChain': 'BhojanChain ಸೇರಿ', 'Who are you?': 'ನೀವು ಯಾರು?', 'Market vendor': 'ಮಾರುಕಟ್ಟೆ ಮಾರಾಟಗಾರ',
    'Wedding venue': 'ಮದುವೆ ಸ್ಥಳ', 'Restaurant / dhaba': 'ರೆಸ್ಟೋರೆಂಟ್ / ಧಾಬಾ', 'NGO / shelter': 'NGO / ಆಶ್ರಯ ಕೇಂದ್ರ',
    'Person / family in need': 'ಅಗತ್ಯವಿರುವ ವ್ಯಕ್ತಿ / ಕುಟುಂಬ', 'I have surplus food to give': 'ನೀಡಲು ನನ್ನ ಬಳಿ ಹೆಚ್ಚುವರಿ ಆಹಾರವಿದೆ',
    'I need food': 'ನನಗೆ ಆಹಾರ ಬೇಕು', 'Pickup address (shown to receivers)': 'ಪಿಕಪ್ ವಿಳಾಸ (ಸ್ವೀಕರಿಸುವವರಿಗೆ ಕಾಣುತ್ತದೆ)',
    'Create a password (6+ characters)': 'ಪಾಸ್‌ವರ್ಡ್ ರಚಿಸಿ (ಕನಿಷ್ಠ 6 ಅಕ್ಷರಗಳು)', 'Choose your area…': 'ನಿಮ್ಮ ಪ್ರದೇಶ ಆಯ್ಕೆಮಾಡಿ…',
    'Already have an account?': 'ಈಗಾಗಲೇ ಖಾತೆ ಇದೆಯೇ?', 'Use my current location': 'ನನ್ನ ಪ್ರಸ್ತುತ ಸ್ಥಳ ಬಳಸಿ',
    'Search your area': 'ನಿಮ್ಮ ಪ್ರದೇಶ ಹುಡುಕಿ', 'Where are you in Belagavi?': 'ಬೆಳಗಾವಿಯಲ್ಲಿ ನೀವು ಎಲ್ಲಿದ್ದೀರಿ?',
    'Could not load the area list. Check your connection and reopen this.': 'ಪ್ರದೇಶಗಳ ಪಟ್ಟಿಯನ್ನು ಲೋಡ್ ಮಾಡಲಾಗಲಿಲ್ಲ. ಸಂಪರ್ಕ ಪರಿಶೀಲಿಸಿ ಮತ್ತೆ ತೆರೆಯಿರಿ.',
    'How much do you need?': 'ನಿಮಗೆ ಎಷ್ಟು ಬೇಕು?', 'Show this pickup code to': 'ಈ ಪಿಕಪ್ ಕೋಡ್ ಅನ್ನು ತೋರಿಸಿ',
    'Pickup ratings': 'ಪಿಕಪ್ ರೇಟಿಂಗ್‌ಗಳು', 'Report a review': 'ವಿಮರ್ಶೆ ವರದಿ ಮಾಡಿ', 'Report a listing issue': 'ಪಟ್ಟಿಯ ಸಮಸ್ಯೆ ವರದಿ ಮಾಡಿ',
    'What is the concern?': 'ಸಮಸ್ಯೆ ಏನು?', 'Details (optional)': 'ವಿವರಗಳು (ಐಚ್ಛಿಕ)',
    'Send report': 'ವರದಿ ಕಳುಹಿಸಿ', 'Thank you for sharing feedback.': 'ಪ್ರತಿಕ್ರಿಯೆ ಹಂಚಿಕೊಂಡಿದ್ದಕ್ಕೆ ಧನ್ಯವಾದಗಳು.',
    'Food condition at handover': 'ಹಸ್ತಾಂತರದ ಸಮಯದ ಆಹಾರದ ಸ್ಥಿತಿ', 'Listing accuracy': 'ಪಟ್ಟಿಯ ನಿಖರತೆ',
    'Pickup coordination': 'ಪಿಕಪ್ ಸಮನ್ವಯ', 'Optimized food pickup route': 'ಉತ್ತಮಗೊಳಿಸಿದ ಆಹಾರ ಪಿಕಪ್ ಮಾರ್ಗ',
    'Visiting order': 'ಭೇಟಿ ಕ್ರಮ', 'Open turn-by-turn directions in Google Maps': 'Google Maps‌ನಲ್ಲಿ ತಿರುವು-ತಿರುವಿನ ದಾರಿ ತೆರೆಯಿರಿ',
    'Admin · Accounts & analytics': 'ನಿರ್ವಾಹಕ · ಖಾತೆಗಳು ಮತ್ತು ವಿಶ್ಲೇಷಣೆ', 'Daily report snapshots': 'ದೈನಂದಿನ ವರದಿ ಪ್ರತಿಗಳು',
    'New accounts': 'ಹೊಸ ಖಾತೆಗಳು', 'New listings': 'ಹೊಸ ಪಟ್ಟಿಗಳು', 'Reservations': 'ಕಾಯ್ದಿರಿಸುವಿಕೆಗಳು',
    'Picked up': 'ಪிகಪ್ ಮಾಡಲಾಗಿದೆ', 'Cancelled': 'ರದ್ದುಗೊಳಿಸಲಾಗಿದೆ', 'Registered account': 'ನೋಂದಾಯಿತ ಖಾತೆ',
    'You are all caught up.': 'ಹೊಸ ಅಧಿಸೂಚನೆಗಳಿಲ್ಲ.', 'of guidance window left': 'ಮಾರ್ಗದರ್ಶನ ಅವಧಿ ಬಾಕಿ',
    'Past guidance window': 'ಮಾರ್ಗದರ್ಶನ ಅವಧಿ ಮುಗಿದಿದೆ', 'Notification': 'ಅಧಿಸೂಚನೆ',
    'Enable browser alerts': 'ಬ್ರೌಸರ್ ಎಚ್ಚರಿಕೆಗಳನ್ನು ಸಕ್ರಿಯಗೊಳಿಸಿ',
    'Reserving food needs a free profile': 'ಆಹಾರ ಕಾಯ್ದಿರಿಸಲು ಉಚಿತ ಪ್ರೊಫೈಲ್ ಬೇಕು',
    'Have surplus to give?': 'ನೀಡಲು ಹೆಚ್ಚುವರಿ ಆಹಾರವಿದೆಯೇ?',
    'to see food near you, sorted by distance.': 'ದೂರದ ಕ್ರಮದಲ್ಲಿ ಹತ್ತಿರದ ಆಹಾರ ನೋಡಲು.',
    'with these filters.': 'ಈ ಫಿಲ್ಟರ್‌ಗಳೊಂದಿಗೆ.',
    'tailor recommendations': 'ಶಿಫಾರಸುಗಳನ್ನು ಹೊಂದಿಸಿ',
    'Estimated full-listing load': 'ಪೂರ್ಣ ಪಟ್ಟಿಯ ಅಂದಾಜು ತೂಕ',
    'Enough listed for your requested amount': 'ನೀವು ಕೇಳಿದ ಪ್ರಮಾಣಕ್ಕೆ ಸಾಕಷ್ಟು ಆಹಾರ ಇದೆ',
    'Estimated load fits your stated capacity': 'ಅಂದಾಜು ತೂಕವು ತಿಳಿಸಿದ ಸಾಮರ್ಥ್ಯಕ್ಕೆ ಹೊಂದುತ್ತದೆ',
    'Estimated load exceeds your stated capacity': 'ಅಂದಾಜು ತೂಕವು ತಿಳಿಸಿದ ಸಾಮರ್ಥ್ಯಕ್ಕಿಂತ ಹೆಚ್ಚಿದೆ',
    'What food is it?': 'ಇದು ಯಾವ ಆಹಾರ?', 'Title (optional)': 'ಶೀರ್ಷಿಕೆ (ಐಚ್ಛಿಕ)',
    'A clear photo helps nearby recipients identify the donation.': 'ಸ್ಪಷ್ಟ ಫೋಟೋ ಹತ್ತಿರದ ಸ್ವೀಕರಿಸುವವರಿಗೆ ಆಹಾರ ಗುರುತಿಸಲು ಸಹಾಯ ಮಾಡುತ್ತದೆ.',
    'Quantity': 'ಪ್ರಮಾಣ', 'Your price per unit (₹)': 'ಪ್ರತಿ ಘಟಕದ ನಿಮ್ಮ ಬೆಲೆ (₹)',
    'Normal market price (₹, optional)': 'ಸಾಮಾನ್ಯ ಮಾರುಕಟ್ಟೆ ಬೆಲೆ (₹, ಐಚ್ಛಿಕ)',
    'How is it stored?': 'ಇದನ್ನು ಹೇಗೆ ಸಂಗ್ರಹಿಸಲಾಗಿದೆ?',
    'Room temp / kept hot': 'ಕೊಠಡಿ ತಾಪಮಾನ / ಬಿಸಿಯಾಗಿ ಇರಿಸಲಾಗಿದೆ',
    'Refrigerated / cold room': 'ರೆಫ್ರಿಜರೇಟರ್ / ತಂಪು ಕೊಠಡಿ',
    'Cooked / bought how many hours ago?': 'ಎಷ್ಟು ಗಂಟೆಗಳ ಹಿಂದೆ ಬೇಯಿಸಲಾಗಿದೆ / ಖರೀದಿಸಲಾಗಿದೆ?',
    'Packaging is intact': 'ಪ್ಯಾಕಿಂಗ್ ಅಖಂಡವಾಗಿದೆ',
    'Handled and packed hygienically': 'ಸ್ವಚ್ಛವಾಗಿ ನಿರ್ವಹಿಸಿ ಪ್ಯಾಕ್ ಮಾಡಲಾಗಿದೆ',
    'No visible spoilage or contamination': 'ಕಾಣುವ ಹಾಳಾಗುವಿಕೆ ಅಥವಾ ಮಾಲಿನ್ಯ ಇಲ್ಲ',
    'Auto-set from the food type. Change if needed.': 'ಆಹಾರದ ಪ್ರಕಾರದಿಂದ ಸ್ವಯಂ ಆಯ್ಕೆ. ಅಗತ್ಯವಿದ್ದರೆ ಬದಲಾಯಿಸಿ.',
    'Publish to nearby NGOs & people': 'ಹತ್ತಿರದ NGOಗಳು ಮತ್ತು ಜನರಿಗೆ ಪ್ರಕಟಿಸಿ',
    'Nobody has reserved your food yet.': 'ಇನ್ನೂ ಯಾರೂ ನಿಮ್ಮ ಆಹಾರ ಕಾಯ್ದಿರಿಸಿಲ್ಲ.',
    'Sign up or log in to see your reservations and listings.': 'ನಿಮ್ಮ ಕಾಯ್ದಿರಿಸುವಿಕೆಗಳು ಮತ್ತು ಪಟ್ಟಿಗಳನ್ನು ನೋಡಲು ನೋಂದಣಿ ಅಥವಾ ಲಾಗಿನ್ ಮಾಡಿ.',
    'Pickup code': 'ಪಿಕಪ್ ಕೋಡ್', 'Mark picked up': 'ಪಿಕಪ್ ಆಗಿದೆ ಎಂದು ಗುರುತಿಸಿ',
    'Mark completed': 'ಪೂರ್ಣವಾಗಿದೆ ಎಂದು ಗುರುತಿಸಿ', 'Optional comment': 'ಐಚ್ಛಿಕ ಅಭಿಪ್ರಾಯ',
    'Submit rating': 'ರೇಟಿಂಗ್ ಸಲ್ಲಿಸಿ', 'Rate this pickup': 'ಈ ಪಿಕಪ್‌ಗೆ ರೇಟಿಂಗ್ ನೀಡಿ',
    'Ratings are not proof of food safety.': 'ರೇಟಿಂಗ್‌ಗಳು ಆಹಾರ ಸುರಕ್ಷತೆಯ ಪುರಾವೆಯಲ್ಲ.',
    'Reviewer identities are not shown.': 'ವಿಮರ್ಶಕರ ಗುರುತು ತೋರಿಸಲಾಗುವುದಿಲ್ಲ.',
    'No pickup ratings yet.': 'ಇನ್ನೂ ಪಿಕಪ್ ರೇಟಿಂಗ್‌ಗಳಿಲ್ಲ.',
    'Call them directly to coordinate.': 'ಸಮನ್ವಯಕ್ಕಾಗಿ ಅವರಿಗೆ ನೇರವಾಗಿ ಕರೆ ಮಾಡಿ.',
    'Everyone': 'ಎಲ್ಲರೂ', 'Type': 'ಪ್ರಕಾರ', 'Sort': 'ವಿಂಗಡಿಸಿ',
    'Estimate what a Rapido or Uber ride costs to move food between two parts of Belagavi.': 'ಬೆಳಗಾವಿಯ ಎರಡು ಭಾಗಗಳ ನಡುವೆ ಆಹಾರ ಸಾಗಿಸಲು Rapido ಅಥವಾ Uber ಪ್ರಯಾಣದ ಅಂದಾಜು ವೆಚ್ಚ ನೋಡಿ.',
    'Handling-time guidance': 'ಆಹಾರ ನಿರ್ವಹಣಾ ಸಮಯದ ಮಾರ್ಗದರ್ಶನ',
    'Notification permission was not granted.': 'ಅಧಿಸೂಚನೆ ಅನುಮತಿ ನೀಡಲಾಗಿಲ್ಲ.',
    'Browser alerts enabled while the app is open.': 'ಆ್ಯಪ್ ತೆರೆದಿರುವಾಗ ಬ್ರೌಸರ್ ಎಚ್ಚರಿಕೆಗಳು ಸಕ್ರಿಯವಾಗಿವೆ.',
    'Switch to light mode': 'ಬೆಳಕು ಮೋಡ್‌ಗೆ ಬದಲಿಸಿ', 'Switch to dark mode': 'ಕತ್ತಲೆ ಮೋಡ್‌ಗೆ ಬದಲಿಸಿ',
    'Where are you in Belagavi?': 'ಬೆಳಗಾವಿಯಲ್ಲಿ ನೀವು ಎಲ್ಲಿದ್ದೀರಿ?',
    'Reserving food needs a free profile (NGO or person in need). Have surplus to give? Sign up as a market vendor, wedding venue or restaurant. ': 'ಆಹಾರ ಕಾಯ್ದಿರಿಸಲು ಉಚಿತ ಪ್ರೊಫೈಲ್ (NGO ಅಥವಾ ಅಗತ್ಯವಿರುವ ವ್ಯಕ್ತಿ) ಬೇಕು. ನೀಡಲು ಹೆಚ್ಚುವರಿ ಆಹಾರವಿದೆಯೇ? ಮಾರುಕಟ್ಟೆ ಮಾರಾಟಗಾರ, ಮದುವೆ ಸ್ಥಳ ಅಥವಾ ರೆಸ್ಟೋರೆಂಟ್ ಆಗಿ ನೋಂದಾಯಿಸಿ. ',
    'Try a wider distance, or check back soon – listings appear as markets and wedding venues finish service.': 'ದೂರವನ್ನು ಹೆಚ್ಚಿಸಿ ಅಥವಾ ಮತ್ತೆ ಪರಿಶೀಲಿಸಿ – ಮಾರುಕಟ್ಟೆಗಳು ಮತ್ತು ಮದುವೆ ಸ್ಥಳಗಳ ಸೇವೆ ಮುಗಿದಂತೆ ಹೊಸ ಪಟ್ಟಿಗಳು ಕಾಣಿಸುತ್ತವೆ.',
    'We show food, NGOs, markets and wedding venues near the area you pick.': 'ನೀವು ಆಯ್ಕೆಮಾಡಿದ ಪ್ರದೇಶದ ಹತ್ತಿರದ ಆಹಾರ, NGOಗಳು, ಮಾರುಕಟ್ಟೆಗಳು ಮತ್ತು ಮದುವೆ ಸ್ಥಳಗಳನ್ನು ತೋರಿಸುತ್ತೇವೆ.',
    'Area centres are approximate (about 1 km).': 'ಪ್ರದೇಶ ಕೇಂದ್ರಗಳು ಅಂದಾಜು (ಸುಮಾರು 1 ಕಿ.ಮೀ.).',
    'No Belagavi area matches that.': 'ಬೆಳಗಾವಿಯಲ್ಲಿ ಆ ಪ್ರದೇಶ ಹೊಂದಿಕೆಯಾಗಲಿಲ್ಲ.',
    'Locating…': 'ಸ್ಥಳ ಹುಡುಕಲಾಗುತ್ತಿದೆ…', 'Already have an account?': 'ಈಗಾಗಲೇ ಖಾತೆ ಇದೆಯೇ?',
    'New here?': 'ಹೊಸದಾಗಿ ಬಂದಿದ್ದೀರಾ?', 'Create an account': 'ಖಾತೆ ರಚಿಸಿ',
    'Forgot your password?': 'ಪಾಸ್‌ವರ್ಡ್ ಮರೆತಿರಾ?', 'Admin login': 'ನಿರ್ವಾಹಕ ಲಾಗಿನ್',
    'Reset your password': 'ನಿಮ್ಮ ಪಾಸ್‌ವರ್ಡ್ ಮರುಹೊಂದಿಸಿ', 'Change password': 'ಪಾಸ್‌ವರ್ಡ್ ಬದಲಿಸಿ',
    'Current password': 'ಪ್ರಸ್ತುತ ಪಾಸ್‌ವರ್ಡ್', 'New password (8+ characters)': 'ಹೊಸ ಪಾಸ್‌ವರ್ಡ್ (ಕನಿಷ್ಠ 8 ಅಕ್ಷರಗಳು)',
    'Confirm new password': 'ಹೊಸ ಪಾಸ್‌ವರ್ಡ್ ದೃಢೀಕರಿಸಿ', 'Update password': 'ಪಾಸ್‌ವರ್ಡ್ ನವೀಕರಿಸಿ',
    'Edit profile location': 'ಪ್ರೊಫೈಲ್ ಸ್ಥಳ ಸಂಪಾದಿಸಿ', 'Street, house/shop or landmark': 'ರಸ್ತೆ, ಮನೆ/ಅಂಗಡಿ ಅಥವಾ ಗುರುತುಸ್ಥಳ',
    'Save location': 'ಸ್ಥಳ ಉಳಿಸಿ', 'Edit address & location': 'ವಿಳಾಸ ಮತ್ತು ಸ್ಥಳ ಸಂಪಾದಿಸಿ',
    'Your account is saved on the server.': 'ನಿಮ್ಮ ಖಾತೆ ಸರ್ವರ್‌ನಲ್ಲಿ ಉಳಿಸಲಾಗಿದೆ.',
    'Log out here and log in again any time, on any phone, with your mobile number and password.': 'ಯಾವುದೇ ಸಮಯದಲ್ಲಿ, ಯಾವುದೇ ಫೋನ್‌ನಲ್ಲಿ ನಿಮ್ಮ ಮೊಬೈಲ್ ಸಂಖ್ಯೆ ಮತ್ತು ಪಾಸ್‌ವರ್ಡ್ ಬಳಸಿ ಲಾಗ್‌ಔಟ್ ಮಾಡಿ ಮತ್ತೆ ಲಾಗಿನ್ ಆಗಬಹುದು.',
    'Log out': 'ಲಾಗ್‌ಔಟ್', 'Open admin accounts': 'ನಿರ್ವಾಹಕ ಖಾತೆಗಳನ್ನು ತೆರೆಯಿರಿ',
    'Edit food listing': 'ಆಹಾರ ಪಟ್ಟಿಯನ್ನು ಸಂಪಾದಿಸಿ', 'Replace food image': 'ಆಹಾರದ ಫೋಟೋ ಬದಲಿಸಿ',
    'Food type': 'ಆಹಾರದ ಪ್ರಕಾರ', 'Total quantity': 'ಒಟ್ಟು ಪ್ರಮಾಣ', 'Price per unit': 'ಪ್ರತಿ ಘಟಕದ ಬೆಲೆ',
    'Safe-hours limit': 'ಸುರಕ್ಷಿತ ಗಂಟೆಗಳ ಮಿತಿ', 'Already reserved or picked-up quantity cannot be removed.': 'ಈಗಾಗಲೇ ಕಾಯ್ದಿರಿಸಿದ ಅಥವಾ ಪಿಕಪ್ ಮಾಡಿದ ಪ್ರಮಾಣವನ್ನು ತೆಗೆದುಹಾಕಲಾಗುವುದಿಲ್ಲ.',
    'Estimate only, from typical Karnataka city fares.': 'ಕರ್ನಾಟಕ ನಗರದ ಸಾಮಾನ್ಯ ದರಗಳ ಆಧಾರದ ಅಂದಾಜು ಮಾತ್ರ.',
    'This load is too big for one ride; split it or use a pickup van.': 'ಈ ಭಾರ ಒಂದೇ ಪ್ರಯಾಣಕ್ಕೆ ಹೆಚ್ಚು; ಹಂಚಿ ಅಥವಾ ಪಿಕಪ್ ವ್ಯಾನ್ ಬಳಸಿ.',
    'Pickup from': 'ಇಲ್ಲಿಂದ ಪಿಕಪ್', 'Deliver to': 'ಇಲ್ಲಿಗೆ ತಲುಪಿಸಿ',
    'Load (kg). 1 plate is about 0.4 kg': 'ಭಾರ (ಕೆ.ಜಿ.). 1 ತಟ್ಟೆ ಸುಮಾರು 0.4 ಕೆ.ಜಿ.',
    'Room temp / hot': 'ಕೊಠಡಿ ತಾಪಮಾನ / ಬಿಸಿ', 'Fridge / cold': 'ಫ್ರಿಜ್ / ತಂಪು',
    'These are guidelines, not guarantees.': 'ಇವು ಮಾರ್ಗಸೂಚಿಗಳು, ಖಾತರಿಗಳಲ್ಲ.',
    'Log in as admin': 'ನಿರ್ವಾಹಕರಾಗಿ ಲಾಗಿನ್ ಮಾಡಿ', 'Your price per unit (₹)': 'ಪ್ರತಿ ಘಟಕದ ನಿಮ್ಮ ಬೆಲೆ (₹)',
    'Share surplus food': 'ಹೆಚ್ಚುವರಿ ಆಹಾರ ಹಂಚಿ', 'Posting as': 'ಇವರಾಗಿ ಪ್ರಕಟಿಸಲಾಗುತ್ತಿದೆ',
    'Pickup is from your registered location.': 'ಪಿಕಪ್ ನಿಮ್ಮ ನೋಂದಾಯಿತ ಸ್ಥಳದಿಂದ.',
    'Title (optional)': 'ಶೀರ್ಷಿಕೆ (ಐಚ್ಛಿಕ)', 'Details (optional)': 'ವಿವರಗಳು (ಐಚ್ಛಿಕ)',
    'Give it away for free': 'ಉಚಿತವಾಗಿ ನೀಡಿ', 'Your own safe-hours limit (optional)': 'ನಿಮ್ಮ ಸುರಕ್ಷಿತ ಗಂಟೆಗಳ ಮಿತಿ (ಐಚ್ಛಿಕ)',
    'No visible spoilage or contamination': 'ಕಾಣುವ ಹಾಳಾಗುವಿಕೆ ಅಥವಾ ಮಾಲಿನ್ಯ ಇಲ್ಲ',
    'Only participants in this completed pickup can rate it. Ratings are not proof of food safety.': 'ಪೂರ್ಣಗೊಂಡ ಪಿಕಪ್‌ನ ಭಾಗವಹಿಸಿದವರು ಮಾತ್ರ ರೇಟಿಂಗ್ ನೀಡಬಹುದು. ರೇಟಿಂಗ್ ಆಹಾರ ಸುರಕ್ಷತೆಯ ಪುರಾವೆಯಲ್ಲ.',
    'Keep feedback respectful and specific.': 'ಪ್ರತಿಕ್ರಿಯೆಯನ್ನು ಗೌರವಯುತವಾಗಿ ಮತ್ತು ಸ್ಪಷ್ಟವಾಗಿ ನೀಡಿ.',
    'Reservations on my food': 'ನನ್ನ ಆಹಾರದ ಕಾಯ್ದಿರಿಸುವಿಕೆಗಳು', 'My listings': 'ನನ್ನ ಪಟ್ಟಿಗಳು',
    'You have not shared anything yet. Use the Share food tab.': 'ನೀವು ಇನ್ನೂ ಏನನ್ನೂ ಹಂಚಿಲ್ಲ. ಆಹಾರ ಹಂಚಿಕೆ ಟ್ಯಾಬ್ ಬಳಸಿ.',
    'You have not reserved any food yet. Find some in the Find food tab.': 'ನೀವು ಇನ್ನೂ ಆಹಾರ ಕಾಯ್ದಿರಿಸಿಲ್ಲ. ಆಹಾರ ಹುಡುಕಿ ಟ್ಯಾಬ್‌ನಲ್ಲಿ ನೋಡಿ.',
    'Take down': 'ತೆಗೆದುಹಾಕಿ', 'Delete': 'ಅಳಿಸಿ', 'Edit': 'ಸಂಪಾದಿಸಿ',
    'Set your location to see NGOs, markets, wedding venues and restaurants around you.': 'ನಿಮ್ಮ ಸುತ್ತಲಿನ NGOಗಳು, ಮಾರುಕಟ್ಟೆಗಳು, ಮದುವೆ ಸ್ಥಳಗಳು ಮತ್ತು ರೆಸ್ಟೋರೆಂಟ್‌ಗಳನ್ನು ನೋಡಲು ಸ್ಥಳ ಆಯ್ಕೆಮಾಡಿ.',
    'Organisations registered near': 'ಇಲ್ಲಿ ನೋಂದಾಯಿಸಿದ ಸಂಸ್ಥೆಗಳು',
    'Estimate what a Rapido or Uber ride costs to move food between two parts of Belagavi.': 'ಬೆಳಗಾವಿಯ ಎರಡು ಭಾಗಗಳ ನಡುವೆ ಆಹಾರ ಸಾಗಿಸಲು Rapido ಅಥವಾ Uber ಪ್ರಯಾಣದ ಅಂದಾಜು ವೆಚ್ಚ ನೋಡಿ.',
    'Could not load the Belagavi area list. Check your connection and reopen this tab.': 'ಬೆಳಗಾವಿ ಪ್ರದೇಶಗಳ ಪಟ್ಟಿ ಲೋಡ್ ಆಗಲಿಲ್ಲ. ಸಂಪರ್ಕ ಪರಿಶೀಲಿಸಿ ಈ ಟ್ಯಾಬ್ ಮತ್ತೆ ತೆರೆಯಿರಿ.',
    'BhojanChain counts from when the food was cooked (or bought) and applies conservative time limits.': 'ಆಹಾರ ಬೇಯಿಸಿದ (ಅಥವಾ ಖರೀದಿಸಿದ) ಸಮಯದಿಂದ ಎಣಿಸಿ BhojanChain ಎಚ್ಚರಿಕೆಯ ಸಮಯ ಮಿತಿಗಳನ್ನು ಅನ್ವಯಿಸುತ್ತದೆ.',
    'Listings show a live guidance-window countdown; this cannot confirm that food is safe.': 'ಪಟ್ಟಿಗಳು ಮಾರ್ಗದರ್ಶನ ಅವಧಿಯ ಲೈವ್ ಎಣಿಕೆಯನ್ನು ತೋರಿಸುತ್ತವೆ; ಇದು ಆಹಾರ ಸುರಕ್ಷತೆಯನ್ನು ಖಚಿತಪಡಿಸುವುದಿಲ್ಲ.',
    'Donors can shorten the limit but never extend it, and listings are hidden when the window expires.': 'ದಾನಿಗಳು ಮಿತಿಯನ್ನು ಕಡಿಮೆ ಮಾಡಬಹುದು, ಹೆಚ್ಚಿಸಲು ಸಾಧ್ಯವಿಲ್ಲ; ಅವಧಿ ಮುಗಿದಾಗ ಪಟ್ಟಿಗಳನ್ನು ಮರೆಮಾಡಲಾಗುತ್ತದೆ.',
    'Time, storage, temperature and transport all matter.': 'ಸಮಯ, ಸಂಗ್ರಹಣೆ, ತಾಪಮಾನ ಮತ್ತು ಸಾಗಣೆ ಎಲ್ಲವೂ ಮುಖ್ಯ.',
    'Do not rely on a photo, checklist, smell or taste to prove food is safe; follow local food-safety guidance, and discard food when its handling history is uncertain.': 'ಫೋಟೋ, ಪರಿಶೀಲನಾ ಪಟ್ಟಿ, ವಾಸನೆ ಅಥವಾ ರುಚಿಯಿಂದ ಆಹಾರ ಸುರಕ್ಷಿತವೆಂದು ತೀರ್ಮಾನಿಸಬೇಡಿ; ಸ್ಥಳೀಯ ಆಹಾರ ಸುರಕ್ಷತಾ ಮಾರ್ಗದರ್ಶನ ಪಾಲಿಸಿ ಮತ್ತು ನಿರ್ವಹಣೆಯ ಇತಿಹಾಸ ತಿಳಿಯದಿದ್ದರೆ ಆಹಾರ ತ್ಯಜಿಸಿ.',
    'No records in this range.': 'ಈ ಅವಧಿಯಲ್ಲಿ ದಾಖಲೆಗಳಿಲ್ಲ.',
    'Total donors': 'ಒಟ್ಟು ದಾನಿಗಳು', 'Total NGOs': 'ಒಟ್ಟು NGOಗಳು', 'Total listings': 'ಒಟ್ಟು ಪಟ್ಟಿಗಳು',
    'Completed reservations': 'ಪೂರ್ಣಗೊಂಡ ಕಾಯ್ದಿರಿಸುವಿಕೆಗಳು', 'Quantity rescued, by unit': 'ಘಟಕದಂತೆ ಉಳಿಸಿದ ಪ್ರಮಾಣ',
    'Completed reservations trend': 'ಪೂರ್ಣಗೊಂಡ ಕಾಯ್ದಿರಿಸುವಿಕೆಗಳ ಪ್ರವೃತ್ತಿ',
    'Food distribution by completed reservations': 'ಪೂರ್ಣಗೊಂಡ ಕಾಯ್ದಿರಿಸುವಿಕೆಗಳ ಆಹಾರ ಹಂಚಿಕೆ',
    'Rescued food by type and unit': 'ಪ್ರಕಾರ ಮತ್ತು ಘಟಕದಂತೆ ಉಳಿಸಿದ ಆಹಾರ',
    'No completed reservations recorded yet.': 'ಇನ್ನೂ ಪೂರ್ಣಗೊಂಡ ಕಾಯ್ದಿರಿಸುವಿಕೆಗಳಿಲ್ಲ.',
    'No daily snapshots yet.': 'ಇನ್ನೂ ದೈನಂದಿನ ವರದಿ ಪ್ರತಿಗಳಿಲ್ಲ.',
    'Safety and trust reports': 'ಸುರಕ್ಷತೆ ಮತ್ತು ನಂಬಿಕೆ ವರದಿಗಳು',
    'No reports.': 'ವರದಿಗಳಿಲ್ಲ.', 'No accounts.': 'ಖಾತೆಗಳಿಲ್ಲ.',
    'Period: daily · report dates use India time.': 'ಅವಧಿ: ದೈನಂದಿನ · ವರದಿ ದಿನಾಂಕಗಳು ಭಾರತದ ಸಮಯದಲ್ಲಿವೆ.',
    'Mark reviewed': 'ಪರಿಶೀಲಿಸಲಾಗಿದೆ ಎಂದು ಗುರುತಿಸಿ', 'Reported by': 'ವರದಿ ಮಾಡಿದವರು',
    'Account management': 'ಖಾತೆ ನಿರ್ವಹಣೆ', 'Close': 'ಮುಚ್ಚಿ',
    'FREE': 'ಉಚಿತ', 'Free': 'ಉಚಿತ', 'Reserved': 'ಕಾಯ್ದಿರಿಸಲಾಗಿದೆ',
    'Confirmed': 'ದೃಢೀಕರಿಸಲಾಗಿದೆ', 'Picked up': 'ಪಿಕಪ್ ಆಗಿದೆ', 'Completed': 'ಪೂರ್ಣಗೊಂಡಿದೆ',
    'Cancelled': 'ರದ್ದಾಗಿದೆ', 'Rated': 'ರೇಟಿಂಗ್ ನೀಡಲಾಗಿದೆ', 'Expired': 'ಅವಧಿ ಮುಗಿದಿದೆ',
    ' listings near ': ' ಪಟ್ಟಿಗಳು ಹತ್ತಿರ ', ' listings': ' ಪಟ್ಟಿಗಳು',
    'left in guidance window': 'ಮಾರ್ಗದರ್ಶನ ಅವಧಿ ಬಾಕಿ', 'guidance window passed': 'ಮಾರ್ಗದರ್ಶನ ಅವಧಿ ಮುಗಿದಿದೆ',
    'Handling guidance expires': 'ನಿರ್ವಹಣಾ ಮಾರ್ಗದರ್ಶನ ಮುಗಿಯುವ ಸಮಯ',
    'kept cold': 'ತಂಪಾಗಿ ಇಡಲಾಗಿದೆ', 'room temp / hot-held': 'ಕೊಠಡಿ ತಾಪಮಾನ / ಬಿಸಿಯಾಗಿ ಇರಿಸಲಾಗಿದೆ',
    'Donor-reported temperature:': 'ದಾನಿ ವರದಿ ಮಾಡಿದ ತಾಪಮಾನ:',
    '(not independently verified).': '(ಸ್ವತಂತ್ರವಾಗಿ ಪರಿಶೀಲಿಸಿಲ್ಲ).',
    'Pickup ride estimate': 'ಪಿಕಪ್ ಪ್ರಯಾಣದ ಅಂದಾಜು',
    'too much load': 'ಭಾರ ಹೆಚ್ಚು', 'cheapest that fits': 'ಹೊಂದುವ ಕಡಿಮೆ ವೆಚ್ಚದ ಆಯ್ಕೆ',
    'Saved profile no longer exists. Please log in again.': 'ಉಳಿಸಿದ ಪ್ರೊಫೈಲ್ ಇಲ್ಲ. ದಯವಿಟ್ಟು ಮತ್ತೆ ಲಾಗಿನ್ ಮಾಡಿ.',
    'Estimate only, from typical Karnataka city fares.': 'ಕರ್ನಾಟಕ ನಗರದ ಸಾಮಾನ್ಯ ದರಗಳ ಆಧಾರದ ಅಂದಾಜು ಮಾತ್ರ.',
  },
  hi: {
    'Surplus food in Belagavi → people who need it': 'बेलगावी का अतिरिक्त भोजन → ज़रूरतमंद लोगों तक',
    'Sign up': 'साइन अप', 'Log in / Sign up': 'लॉग इन / साइन अप', 'Your profile': 'आपकी प्रोफ़ाइल',
    'Choose language': 'भाषा चुनें', 'Find food': 'भोजन खोजें', 'Share food': 'भोजन साझा करें',
    'My activity': 'मेरी गतिविधि', 'Nearby network': 'आस-पास का नेटवर्क', 'Ride cost': 'यात्रा लागत',
    'Shelf-life guide': 'उपयोग-अवधि मार्गदर्शिका', 'Our impact': 'हमारा प्रभाव',
    'Rescue food. Nourish communities.': 'भोजन बचाएँ। समुदायों को पोषण दें।',
    'Loading…': 'लोड हो रहा है…', 'Set your location': 'अपना स्थान चुनें',
    'Set location': 'स्थान चुनें', 'All food': 'सभी भोजन', 'Cooked': 'पका हुआ',
    'Raw / groceries': 'कच्चा / किराना', 'Best match': 'सर्वोत्तम मिलान',
    'Nearest first': 'पहले निकटतम', 'Expiring soonest': 'पहले समाप्त होने वाला',
    'Veg only': 'केवल शाकाहारी', 'Free only': 'केवल निःशुल्क', 'Within 2 km': '2 किमी के भीतर',
    'Within 5 km': '5 किमी के भीतर', 'Within 10 km': '10 किमी के भीतर',
    'Within 25 km': '25 किमी के भीतर', 'Within 50 km': '50 किमी के भीतर',
    'New donor': 'नया दाता', 'Raw': 'कच्चा', 'Veg': 'शाकाहारी', 'Non-veg': 'मांसाहारी',
    'Reserve free': 'निःशुल्क आरक्षित करें', 'Reserve': 'आरक्षित करें', 'Report issue': 'समस्या बताएँ',
    'Add pickup': 'पिकअप जोड़ें', 'Clear': 'हटाएँ', 'Optimize route': 'मार्ग बेहतर करें',
    'Plan multiple pickups': 'कई पिकअप की योजना बनाएँ',
    'Select up to eight locations; the route returns to your saved NGO address.': 'आठ स्थान तक चुनें; मार्ग आपके सहेजे गए NGO पते पर लौटेगा।',
    'Nothing here right now': 'अभी यहाँ कुछ नहीं है', 'No surplus food listed': 'अतिरिक्त भोजन सूचीबद्ध नहीं है',
    'Cancel': 'रद्द करें', 'Close': 'बंद करें', 'Done': 'पूरा', 'Save changes': 'बदलाव सहेजें',
    'Create profile': 'प्रोफ़ाइल बनाएँ', 'Log in': 'लॉग इन', 'Password': 'पासवर्ड',
    'Name': 'नाम', 'Mobile number': 'मोबाइल नंबर', 'Area of Belagavi': 'बेलगावी का क्षेत्र',
    'Address (optional)': 'पता (वैकल्पिक)', 'Food type': 'भोजन का प्रकार', 'Title': 'शीर्षक',
    'Details': 'विवरण', 'Unit': 'इकाई', 'Storage': 'भंडारण', 'Vegetarian': 'शाकाहारी',
    'Give it away for free': 'मुफ़्त में दें', 'Share surplus food': 'अतिरिक्त भोजन साझा करें',
    'My reservations': 'मेरे आरक्षण', 'Incoming reservations': 'प्राप्त आरक्षण',
    'Confirm reservation': 'आरक्षण की पुष्टि करें', 'Mark as picked up': 'पिकअप हुआ चिह्नित करें',
    'Mark completed': 'पूरा हुआ चिह्नित करें', 'Reservation confirmed.': 'आरक्षण की पुष्टि हुई।',
    'Account management': 'खाता प्रबंधन', 'Reset password': 'पासवर्ड रीसेट करें',
    'Delete account': 'खाता हटाएँ', 'Mark reviewed': 'समीक्षित चिह्नित करें',
    'Safety and trust reports': 'सुरक्षा और विश्वास रिपोर्ट', 'Daily report snapshots': 'दैनिक रिपोर्ट सारांश',
    'Report range': 'रिपोर्ट अवधि', 'Daily · 30 days': 'दैनिक · 30 दिन',
    'Weekly · 12 weeks': 'साप्ताहिक · 12 सप्ताह', 'Monthly · 12 months': 'मासिक · 12 महीने',
    'Yearly · 5 years': 'वार्षिक · 5 वर्ष', 'Export analytics CSV': 'विश्लेषण CSV निर्यात करें',
    'Download daily PDF': 'दैनिक PDF डाउनलोड करें', 'Download daily CSV': 'दैनिक CSV डाउनलोड करें',
    'Total donors': 'कुल दाता', 'Total NGOs': 'कुल NGO', 'Total listings': 'कुल सूचियाँ',
    'Completed reservations': 'पूरे हुए आरक्षण', 'Rescued food by type and unit': 'प्रकार और इकाई के अनुसार बचाया भोजन',
    'Food': 'भोजन', 'No completed reservations recorded yet.': 'अभी तक कोई आरक्षण पूरा नहीं हुआ।',
    'Join BhojanChain': 'BhojanChain से जुड़ें', 'Who are you?': 'आप कौन हैं?', 'Market vendor': 'बाज़ार विक्रेता',
    'Wedding venue': 'विवाह स्थल', 'Restaurant / dhaba': 'रेस्तराँ / ढाबा', 'NGO / shelter': 'NGO / आश्रय',
    'Person / family in need': 'ज़रूरतमंद व्यक्ति / परिवार', 'I have surplus food to give': 'मेरे पास देने के लिए अतिरिक्त भोजन है',
    'I need food': 'मुझे भोजन चाहिए', 'Pickup address (shown to receivers)': 'पिकअप पता (प्राप्तकर्ताओं को दिखेगा)',
    'Create a password (6+ characters)': 'पासवर्ड बनाएँ (कम से कम 6 अक्षर)', 'Choose your area…': 'अपना क्षेत्र चुनें…',
    'Already have an account?': 'पहले से खाता है?', 'Use my current location': 'मेरी वर्तमान जगह का उपयोग करें',
    'Search your area': 'अपना क्षेत्र खोजें', 'Where are you in Belagavi?': 'बेलगावी में आप कहाँ हैं?',
    'Could not load the area list. Check your connection and reopen this.': 'क्षेत्र सूची लोड नहीं हुई। कनेक्शन जाँचें और फिर खोलें।',
    'How much do you need?': 'आपको कितनी मात्रा चाहिए?', 'Show this pickup code to': 'यह पिकअप कोड इन्हें दिखाएँ',
    'Pickup ratings': 'पिकअप रेटिंग', 'Report a review': 'समीक्षा की रिपोर्ट करें', 'Report a listing issue': 'सूची की समस्या बताएँ',
    'What is the concern?': 'समस्या क्या है?', 'Details (optional)': 'विवरण (वैकल्पिक)',
    'Send report': 'रिपोर्ट भेजें', 'Thank you for sharing feedback.': 'प्रतिक्रिया साझा करने के लिए धन्यवाद।',
    'Food condition at handover': 'सौंपते समय भोजन की स्थिति', 'Listing accuracy': 'सूची की सटीकता',
    'Pickup coordination': 'पिकअप समन्वय', 'Optimized food pickup route': 'अनुकूलित भोजन पिकअप मार्ग',
    'Visiting order': 'यात्रा क्रम', 'Open turn-by-turn directions in Google Maps': 'Google Maps में बारी-बारी दिशा खोलें',
    'Admin · Accounts & analytics': 'व्यवस्थापक · खाते और विश्लेषण', 'Daily report snapshots': 'दैनिक रिपोर्ट सारांश',
    'New accounts': 'नए खाते', 'New listings': 'नई सूचियाँ', 'Reservations': 'आरक्षण',
    'Picked up': 'पिकअप हुआ', 'Cancelled': 'रद्द', 'Registered account': 'पंजीकृत खाता',
    'You are all caught up.': 'आपकी सभी सूचनाएँ देख ली गई हैं।', 'of guidance window left': 'मार्गदर्शन अवधि शेष',
    'Past guidance window': 'मार्गदर्शन अवधि समाप्त', 'Notification': 'सूचना',
    'Enable browser alerts': 'ब्राउज़र अलर्ट चालू करें',
    'Reserving food needs a free profile': 'भोजन आरक्षित करने के लिए निःशुल्क प्रोफ़ाइल चाहिए',
    'Have surplus to give?': 'क्या आपके पास अतिरिक्त भोजन है?',
    'to see food near you, sorted by distance.': 'दूरी के अनुसार आस-पास का भोजन देखने के लिए।',
    'with these filters.': 'इन फ़िल्टर के साथ।',
    'tailor recommendations': 'सुझाव अपने अनुसार करें',
    'Estimated full-listing load': 'पूरी सूची का अनुमानित भार',
    'Enough listed for your requested amount': 'आपकी माँगी मात्रा के लिए पर्याप्त सूचीबद्ध है',
    'Estimated load fits your stated capacity': 'अनुमानित भार बताई क्षमता में है',
    'Estimated load exceeds your stated capacity': 'अनुमानित भार बताई क्षमता से अधिक है',
    'What food is it?': 'यह कौन-सा भोजन है?', 'Title (optional)': 'शीर्षक (वैकल्पिक)',
    'A clear photo helps nearby recipients identify the donation.': 'स्पष्ट तस्वीर से पास के प्राप्तकर्ता भोजन पहचान सकते हैं।',
    'Quantity': 'मात्रा', 'Your price per unit (₹)': 'प्रति इकाई आपका मूल्य (₹)',
    'Normal market price (₹, optional)': 'सामान्य बाज़ार मूल्य (₹, वैकल्पिक)',
    'How is it stored?': 'इसे कैसे रखा गया है?',
    'Room temp / kept hot': 'कमरे के तापमान पर / गर्म रखा',
    'Refrigerated / cold room': 'रेफ़्रिजरेटर / ठंडा कमरा',
    'Cooked / bought how many hours ago?': 'कितने घंटे पहले पकाया / खरीदा गया?',
    'Packaging is intact': 'पैकेजिंग सही है',
    'Handled and packed hygienically': 'स्वच्छ तरीके से संभाला और पैक किया',
    'No visible spoilage or contamination': 'खराब होने या दूषित होने के दिखने वाले संकेत नहीं',
    'Auto-set from the food type. Change if needed.': 'भोजन प्रकार के अनुसार अपने-आप चुना गया। ज़रूरत हो तो बदलें।',
    'Publish to nearby NGOs & people': 'आस-पास के NGO और लोगों के लिए प्रकाशित करें',
    'Nobody has reserved your food yet.': 'अभी तक किसी ने आपका भोजन आरक्षित नहीं किया।',
    'Sign up or log in to see your reservations and listings.': 'अपने आरक्षण और सूचियाँ देखने के लिए साइन अप या लॉग इन करें।',
    'Pickup code': 'पिकअप कोड', 'Mark picked up': 'पिकअप हुआ चिह्नित करें',
    'Mark completed': 'पूरा हुआ चिह्नित करें', 'Optional comment': 'वैकल्पिक टिप्पणी',
    'Submit rating': 'रेटिंग जमा करें', 'Rate this pickup': 'इस पिकअप को रेट करें',
    'Ratings are not proof of food safety.': 'रेटिंग खाद्य सुरक्षा का प्रमाण नहीं है।',
    'Reviewer identities are not shown.': 'समीक्षक की पहचान नहीं दिखाई जाती।',
    'No pickup ratings yet.': 'अभी तक कोई पिकअप रेटिंग नहीं।',
    'Call them directly to coordinate.': 'समन्वय के लिए उन्हें सीधे कॉल करें।',
    'Everyone': 'सभी', 'Type': 'प्रकार', 'Sort': 'क्रम',
    'Estimate what a Rapido or Uber ride costs to move food between two parts of Belagavi.': 'बेलगावी के दो इलाकों के बीच भोजन ले जाने के Rapido या Uber किराए का अनुमान देखें।',
    'Handling-time guidance': 'भोजन संभालने की समय-सीमा',
    'Notification permission was not granted.': 'सूचना की अनुमति नहीं दी गई।',
    'Browser alerts enabled while the app is open.': 'ऐप खुला रहने पर ब्राउज़र अलर्ट चालू हैं।',
    'Switch to light mode': 'लाइट मोड पर जाएँ', 'Switch to dark mode': 'डार्क मोड पर जाएँ',
    'Where are you in Belagavi?': 'बेलगावी में आप कहाँ हैं?',
    'Reserving food needs a free profile (NGO or person in need). Have surplus to give? Sign up as a market vendor, wedding venue or restaurant. ': 'भोजन आरक्षित करने के लिए निःशुल्क प्रोफ़ाइल (NGO या ज़रूरतमंद व्यक्ति) चाहिए। क्या आपके पास अतिरिक्त भोजन है? बाज़ार विक्रेता, विवाह स्थल या रेस्तराँ के रूप में साइन अप करें। ',
    'Try a wider distance, or check back soon – listings appear as markets and wedding venues finish service.': 'दायरा बढ़ाएँ या बाद में फिर देखें—बाज़ार और विवाह स्थल की सेवा पूरी होने पर नई सूचियाँ आती हैं।',
    'We show food, NGOs, markets and wedding venues near the area you pick.': 'आपके चुने हुए क्षेत्र के आस-पास भोजन, NGO, बाज़ार और विवाह स्थल दिखाए जाते हैं।',
    'Area centres are approximate (about 1 km).': 'क्षेत्र के केंद्र अनुमानित हैं (लगभग 1 किमी)।',
    'No Belagavi area matches that.': 'बेलगावी का कोई क्षेत्र इससे मेल नहीं खाता।',
    'Locating…': 'स्थान खोजा जा रहा है…', 'Already have an account?': 'पहले से खाता है?',
    'New here?': 'यहाँ नए हैं?', 'Create an account': 'खाता बनाएँ',
    'Forgot your password?': 'पासवर्ड भूल गए?', 'Admin login': 'व्यवस्थापक लॉगिन',
    'Reset your password': 'अपना पासवर्ड रीसेट करें', 'Change password': 'पासवर्ड बदलें',
    'Current password': 'वर्तमान पासवर्ड', 'New password (8+ characters)': 'नया पासवर्ड (कम से कम 8 अक्षर)',
    'Confirm new password': 'नए पासवर्ड की पुष्टि करें', 'Update password': 'पासवर्ड अपडेट करें',
    'Edit profile location': 'प्रोफ़ाइल स्थान संपादित करें', 'Street, house/shop or landmark': 'सड़क, घर/दुकान या पहचान-स्थल',
    'Save location': 'स्थान सहेजें', 'Edit address & location': 'पता और स्थान संपादित करें',
    'Your account is saved on the server.': 'आपका खाता सर्वर पर सहेजा गया है।',
    'Log out here and log in again any time, on any phone, with your mobile number and password.': 'किसी भी समय किसी भी फ़ोन पर अपने मोबाइल नंबर और पासवर्ड से लॉग आउट करके फिर लॉग इन करें।',
    'Log out': 'लॉग आउट', 'Open admin accounts': 'व्यवस्थापक खाते खोलें',
    'Edit food listing': 'भोजन सूची संपादित करें', 'Replace food image': 'भोजन की तस्वीर बदलें',
    'Total quantity': 'कुल मात्रा', 'Price per unit': 'प्रति इकाई मूल्य',
    'Safe-hours limit': 'सुरक्षित अवधि सीमा', 'Already reserved or picked-up quantity cannot be removed.': 'आरक्षित या पिकअप की गई मात्रा हटाई नहीं जा सकती।',
    'Estimate only, from typical Karnataka city fares.': 'कर्नाटक के सामान्य शहर किरायों पर आधारित अनुमान मात्र।',
    'This load is too big for one ride; split it or use a pickup van.': 'यह भार एक यात्रा के लिए अधिक है; इसे बाँटें या पिकअप वैन लें।',
    'Pickup from': 'यहाँ से पिकअप', 'Deliver to': 'यहाँ पहुँचाएँ',
    'Load (kg). 1 plate is about 0.4 kg': 'भार (किग्रा)। 1 थाली लगभग 0.4 किग्रा है',
    'Room temp / hot': 'कमरे के तापमान पर / गर्म', 'Fridge / cold': 'फ्रिज / ठंडा',
    'These are guidelines, not guarantees.': 'ये दिशानिर्देश हैं, गारंटी नहीं।',
    'Log in as admin': 'व्यवस्थापक के रूप में लॉग इन करें',
    'Share surplus food': 'अतिरिक्त भोजन साझा करें', 'Posting as': 'इनके रूप में प्रकाशित',
    'Pickup is from your registered location.': 'पिकअप आपके पंजीकृत स्थान से होगा।',
    'Give it away for free': 'मुफ़्त में दें', 'Your own safe-hours limit (optional)': 'आपकी सुरक्षित अवधि सीमा (वैकल्पिक)',
    'Only participants in this completed pickup can rate it. Ratings are not proof of food safety.': 'पूरी हुई पिकअप के सहभागी ही रेट कर सकते हैं। रेटिंग खाद्य सुरक्षा का प्रमाण नहीं है।',
    'Keep feedback respectful and specific.': 'प्रतिक्रिया सम्मानजनक और स्पष्ट रखें।',
    'Reservations on my food': 'मेरे भोजन के आरक्षण', 'My listings': 'मेरी सूचियाँ',
    'You have not shared anything yet. Use the Share food tab.': 'आपने अभी कुछ साझा नहीं किया। भोजन साझा करें टैब का उपयोग करें।',
    'You have not reserved any food yet. Find some in the Find food tab.': 'आपने अभी भोजन आरक्षित नहीं किया। भोजन खोजें टैब में देखें।',
    'Take down': 'हटाएँ', 'Delete': 'हटाएँ', 'Edit': 'संपादित करें',
    'Set your location to see NGOs, markets, wedding venues and restaurants around you.': 'आस-पास के NGO, बाज़ार, विवाह स्थल और रेस्तराँ देखने के लिए अपना स्थान चुनें।',
    'Could not load the Belagavi area list. Check your connection and reopen this tab.': 'बेलगावी क्षेत्र सूची लोड नहीं हुई। कनेक्शन जाँचें और यह टैब फिर खोलें।',
    'BhojanChain counts from when the food was cooked (or bought) and applies conservative time limits.': 'BhojanChain भोजन पकाने (या खरीदने) के समय से गिनकर सावधानीपूर्ण समय-सीमा लागू करता है।',
    'Listings show a live guidance-window countdown; this cannot confirm that food is safe.': 'सूचियाँ मार्गदर्शन अवधि की लाइव उलटी गिनती दिखाती हैं; इससे भोजन सुरक्षित सिद्ध नहीं होता।',
    'Donors can shorten the limit but never extend it, and listings are hidden when the window expires.': 'दाता अवधि घटा सकते हैं, बढ़ा नहीं सकते; अवधि समाप्त होने पर सूचियाँ छिप जाती हैं।',
    'Time, storage, temperature and transport all matter.': 'समय, भंडारण, तापमान और परिवहन सभी महत्त्वपूर्ण हैं।',
    'Do not rely on a photo, checklist, smell or taste to prove food is safe; follow local food-safety guidance, and discard food when its handling history is uncertain.': 'तस्वीर, जाँच सूची, गंध या स्वाद को सुरक्षा का प्रमाण न मानें; स्थानीय खाद्य-सुरक्षा मार्गदर्शन अपनाएँ और संभालने का इतिहास संदिग्ध हो तो भोजन फेंक दें।',
    'No records in this range.': 'इस अवधि में कोई रिकॉर्ड नहीं।',
    'Total donors': 'कुल दाता', 'Total NGOs': 'कुल NGO', 'Total listings': 'कुल सूचियाँ',
    'Completed reservations': 'पूरे हुए आरक्षण', 'Quantity rescued, by unit': 'इकाई के अनुसार बचाई मात्रा',
    'Completed reservations trend': 'पूरे आरक्षण का रुझान',
    'Food distribution by completed reservations': 'पूरे आरक्षण के अनुसार भोजन वितरण',
    'Rescued food by type and unit': 'प्रकार और इकाई के अनुसार बचाया भोजन',
    'No completed reservations recorded yet.': 'अभी तक कोई आरक्षण पूरा नहीं हुआ।',
    'No daily snapshots yet.': 'अभी दैनिक रिपोर्ट सारांश नहीं हैं।',
    'Safety and trust reports': 'सुरक्षा और विश्वास रिपोर्ट',
    'No reports.': 'कोई रिपोर्ट नहीं।', 'No accounts.': 'कोई खाता नहीं।',
    'Period: daily · report dates use India time.': 'अवधि: दैनिक · रिपोर्ट की तारीखें भारत के समय में हैं।',
    'Mark reviewed': 'समीक्षित चिह्नित करें', 'Reported by': 'रिपोर्टकर्ता',
    'Account management': 'खाता प्रबंधन', 'Close': 'बंद करें',
    'FREE': 'निःशुल्क', 'Free': 'निःशुल्क', 'Reserved': 'आरक्षित',
    'Confirmed': 'पुष्टि हुई', 'Picked up': 'पिकअप हुआ', 'Completed': 'पूरा हुआ',
    'Cancelled': 'रद्द', 'Rated': 'रेट किया', 'Expired': 'समाप्त',
    ' listings near ': ' सूचियाँ आस-पास ', ' listings': ' सूचियाँ',
    'left in guidance window': 'मार्गदर्शन अवधि शेष', 'guidance window passed': 'मार्गदर्शन अवधि समाप्त',
    'Handling guidance expires': 'भोजन-देखभाल मार्गदर्शन समाप्त',
    'kept cold': 'ठंडा रखा', 'room temp / hot-held': 'कमरे के तापमान पर / गर्म रखा',
    'Donor-reported temperature:': 'दाता द्वारा बताया तापमान:',
    '(not independently verified).': '(स्वतंत्र रूप से सत्यापित नहीं)।',
    'Pickup ride estimate': 'पिकअप यात्रा का अनुमान',
    'too much load': 'भार अधिक', 'cheapest that fits': 'क्षमता में सबसे सस्ता',
    'Saved profile no longer exists. Please log in again.': 'सहेजी गई प्रोफ़ाइल मौजूद नहीं है। कृपया फिर से लॉग इन करें।',
  },
  mr: {
    'Surplus food in Belagavi → people who need it': 'बेळगावमधील अतिरिक्त अन्न → गरजू लोकांपर्यंत',
    'Sign up': 'नोंदणी करा', 'Log in / Sign up': 'लॉग इन / नोंदणी', 'Your profile': 'तुमचे प्रोफाइल',
    'Choose language': 'भाषा निवडा', 'Find food': 'अन्न शोधा', 'Share food': 'अन्न वाटा',
    'My activity': 'माझी हालचाल', 'Nearby network': 'जवळचे जाळे', 'Ride cost': 'प्रवास खर्च',
    'Shelf-life guide': 'वापर-अवधी मार्गदर्शक', 'Our impact': 'आपला प्रभाव',
    'Rescue food. Nourish communities.': 'अन्न वाचवा. समुदायांचे पोषण करा.',
    'Loading…': 'लोड होत आहे…', 'Set your location': 'तुमचे ठिकाण निवडा',
    'Set location': 'ठिकाण निवडा', 'All food': 'सर्व अन्न', 'Cooked': 'शिजवलेले',
    'Raw / groceries': 'कच्चे / किराणा', 'Best match': 'सर्वोत्तम जुळणी',
    'Nearest first': 'जवळचे आधी', 'Expiring soonest': 'लवकर संपणारे आधी',
    'Veg only': 'फक्त शाकाहारी', 'Free only': 'फक्त मोफत', 'Within 2 km': '2 किमीच्या आत',
    'Within 5 km': '5 किमीच्या आत', 'Within 10 km': '10 किमीच्या आत',
    'Within 25 km': '25 किमीच्या आत', 'Within 50 km': '50 किमीच्या आत',
    'New donor': 'नवीन दाता', 'Raw': 'कच्चे', 'Veg': 'शाकाहारी', 'Non-veg': 'मांसाहारी',
    'Reserve free': 'मोफत आरक्षित करा', 'Reserve': 'आरक्षित करा', 'Report issue': 'समस्या नोंदवा',
    'Add pickup': 'पिकअप जोडा', 'Clear': 'पुसून टाका', 'Optimize route': 'मार्ग सुधारित करा',
    'Plan multiple pickups': 'अनेक पिकअपचे नियोजन करा',
    'Select up to eight locations; the route returns to your saved NGO address.': 'आठ ठिकाणांपर्यंत निवडा; मार्ग तुमच्या जतन केलेल्या NGO पत्त्यावर परतेल.',
    'Nothing here right now': 'सध्या येथे काहीही नाही', 'No surplus food listed': 'अतिरिक्त अन्नाची यादी नाही',
    'Cancel': 'रद्द करा', 'Close': 'बंद करा', 'Done': 'झाले', 'Save changes': 'बदल जतन करा',
    'Create profile': 'प्रोफाइल तयार करा', 'Log in': 'लॉग इन', 'Password': 'पासवर्ड',
    'Name': 'नाव', 'Mobile number': 'मोबाइल क्रमांक', 'Area of Belagavi': 'बेळगाव परिसर',
    'Address (optional)': 'पत्ता (ऐच्छिक)', 'Food type': 'अन्नाचा प्रकार', 'Title': 'शीर्षक',
    'Details': 'तपशील', 'Unit': 'एकक', 'Storage': 'साठवण', 'Vegetarian': 'शाकाहारी',
    'Give it away for free': 'मोफत द्या', 'Share surplus food': 'अतिरिक्त अन्न वाटा',
    'My reservations': 'माझी आरक्षणे', 'Incoming reservations': 'आलेली आरक्षणे',
    'Confirm reservation': 'आरक्षण निश्चित करा', 'Mark as picked up': 'पिकअप झाले असे नोंदवा',
    'Mark completed': 'पूर्ण झाले असे नोंदवा', 'Reservation confirmed.': 'आरक्षण निश्चित झाले.',
    'Account management': 'खाते व्यवस्थापन', 'Reset password': 'पासवर्ड रीसेट करा',
    'Delete account': 'खाते हटवा', 'Mark reviewed': 'पुनरावलोकन झाले असे नोंदवा',
    'Safety and trust reports': 'सुरक्षा आणि विश्वास अहवाल', 'Daily report snapshots': 'दैनिक अहवाल प्रती',
    'Report range': 'अहवाल कालावधी', 'Daily · 30 days': 'दैनिक · 30 दिवस',
    'Weekly · 12 weeks': 'साप्ताहिक · 12 आठवडे', 'Monthly · 12 months': 'मासिक · 12 महिने',
    'Yearly · 5 years': 'वार्षिक · 5 वर्षे', 'Export analytics CSV': 'विश्लेषण CSV निर्यात करा',
    'Download daily PDF': 'दैनिक PDF डाउनलोड करा', 'Download daily CSV': 'दैनिक CSV डाउनलोड करा',
    'Total donors': 'एकूण दाते', 'Total NGOs': 'एकूण NGO', 'Total listings': 'एकूण याद्या',
    'Completed reservations': 'पूर्ण झालेली आरक्षणे', 'Rescued food by type and unit': 'प्रकार व एककानुसार वाचवलेले अन्न',
    'Food': 'अन्न', 'No completed reservations recorded yet.': 'अद्याप कोणतेही आरक्षण पूर्ण झालेले नाही.',
    'Join BhojanChain': 'BhojanChain मध्ये सहभागी व्हा', 'Who are you?': 'तुम्ही कोण आहात?', 'Market vendor': 'बाजार विक्रेता',
    'Wedding venue': 'लग्न समारंभाचे ठिकाण', 'Restaurant / dhaba': 'रेस्टॉरंट / ढाबा', 'NGO / shelter': 'NGO / निवारा',
    'Person / family in need': 'गरजू व्यक्ती / कुटुंब', 'I have surplus food to give': 'देण्यासाठी माझ्याकडे अतिरिक्त अन्न आहे',
    'I need food': 'मला अन्न हवे आहे', 'Pickup address (shown to receivers)': 'पिकअप पत्ता (स्वीकारकर्त्यांना दिसेल)',
    'Create a password (6+ characters)': 'पासवर्ड तयार करा (किमान 6 अक्षरे)', 'Choose your area…': 'तुमचा परिसर निवडा…',
    'Already have an account?': 'आधीच खाते आहे?', 'Use my current location': 'माझे सध्याचे ठिकाण वापरा',
    'Search your area': 'तुमचा परिसर शोधा', 'Where are you in Belagavi?': 'बेळगावमध्ये तुम्ही कुठे आहात?',
    'Could not load the area list. Check your connection and reopen this.': 'परिसर यादी लोड झाली नाही. कनेक्शन तपासून पुन्हा उघडा.',
    'How much do you need?': 'तुम्हाला किती मात्रा हवी?', 'Show this pickup code to': 'हा पिकअप कोड यांना दाखवा',
    'Pickup ratings': 'पिकअप रेटिंग', 'Report a review': 'अभिप्राय नोंदवा', 'Report a listing issue': 'यादीतील समस्या नोंदवा',
    'What is the concern?': 'समस्या काय आहे?', 'Details (optional)': 'तपशील (ऐच्छिक)',
    'Send report': 'अहवाल पाठवा', 'Thank you for sharing feedback.': 'अभिप्राय दिल्याबद्दल धन्यवाद.',
    'Food condition at handover': 'हस्तांतरणावेळची अन्नाची स्थिती', 'Listing accuracy': 'यादीची अचूकता',
    'Pickup coordination': 'पिकअप समन्वय', 'Optimized food pickup route': 'अनुकूलित अन्न पिकअप मार्ग',
    'Visiting order': 'भेटीचा क्रम', 'Open turn-by-turn directions in Google Maps': 'Google Maps मध्ये वळणावळणाचे मार्ग उघडा',
    'Admin · Accounts & analytics': 'प्रशासक · खाती आणि विश्लेषण', 'Daily report snapshots': 'दैनिक अहवाल प्रती',
    'New accounts': 'नवीन खाती', 'New listings': 'नवीन याद्या', 'Reservations': 'आरक्षणे',
    'Picked up': 'पिकअप झाले', 'Cancelled': 'रद्द केले', 'Registered account': 'नोंदणीकृत खाते',
    'You are all caught up.': 'तुमच्या सर्व सूचना पाहून झाल्या आहेत.', 'of guidance window left': 'मार्गदर्शन कालावधी बाकी',
    'Past guidance window': 'मार्गदर्शन कालावधी संपला', 'Notification': 'सूचना',
    'Enable browser alerts': 'ब्राउझर सूचना सुरू करा',
    'Reserving food needs a free profile': 'अन्न आरक्षित करण्यासाठी मोफत प्रोफाइल आवश्यक आहे',
    'Have surplus to give?': 'देण्यासाठी अतिरिक्त अन्न आहे का?',
    'to see food near you, sorted by distance.': 'अंतरानुसार जवळचे अन्न पाहण्यासाठी.',
    'with these filters.': 'या फिल्टरसह.',
    'tailor recommendations': 'शिफारसी तुमच्यानुसार करा',
    'Estimated full-listing load': 'पूर्ण यादीचे अंदाजे वजन',
    'Enough listed for your requested amount': 'तुम्हाला हवी असलेली मात्रा पुरेशी उपलब्ध आहे',
    'Estimated load fits your stated capacity': 'अंदाजे वजन नमूद क्षमतेत बसते',
    'Estimated load exceeds your stated capacity': 'अंदाजे वजन नमूद क्षमतेपेक्षा जास्त आहे',
    'What food is it?': 'हे कोणते अन्न आहे?', 'Title (optional)': 'शीर्षक (ऐच्छिक)',
    'A clear photo helps nearby recipients identify the donation.': 'स्पष्ट फोटोमुळे जवळचे स्वीकारकर्ते अन्न ओळखू शकतात.',
    'Quantity': 'प्रमाण', 'Your price per unit (₹)': 'प्रति एकक तुमची किंमत (₹)',
    'Normal market price (₹, optional)': 'सामान्य बाजारभाव (₹, ऐच्छिक)',
    'How is it stored?': 'हे कसे साठवले आहे?',
    'Room temp / kept hot': 'खोलीच्या तापमानात / गरम ठेवले',
    'Refrigerated / cold room': 'रेफ्रिजरेटर / थंड खोली',
    'Cooked / bought how many hours ago?': 'किती तासांपूर्वी शिजवले / विकत घेतले?',
    'Packaging is intact': 'पॅकिंग अखंड आहे',
    'Handled and packed hygienically': 'स्वच्छतेने हाताळून पॅक केले',
    'No visible spoilage or contamination': 'दिसणारी नासाडी किंवा दूषितपणा नाही',
    'Auto-set from the food type. Change if needed.': 'अन्नाच्या प्रकारानुसार आपोआप ठरवले. गरज असल्यास बदला.',
    'Publish to nearby NGOs & people': 'जवळच्या NGO आणि लोकांसाठी प्रकाशित करा',
    'Nobody has reserved your food yet.': 'अद्याप कोणीही तुमचे अन्न आरक्षित केलेले नाही.',
    'Sign up or log in to see your reservations and listings.': 'तुमची आरक्षणे आणि याद्या पाहण्यासाठी नोंदणी किंवा लॉग इन करा.',
    'Pickup code': 'पिकअप कोड', 'Mark picked up': 'पिकअप झाले असे नोंदवा',
    'Mark completed': 'पूर्ण झाले असे नोंदवा', 'Optional comment': 'ऐच्छिक अभिप्राय',
    'Submit rating': 'रेटिंग पाठवा', 'Rate this pickup': 'या पिकअपला रेटिंग द्या',
    'Ratings are not proof of food safety.': 'रेटिंग हे अन्न-सुरक्षिततेचा पुरावा नाही.',
    'Reviewer identities are not shown.': 'अभिप्राय देणाऱ्यांची ओळख दाखवली जात नाही.',
    'No pickup ratings yet.': 'अद्याप पिकअप रेटिंग नाही.',
    'Call them directly to coordinate.': 'समन्वयासाठी त्यांना थेट फोन करा.',
    'Everyone': 'सर्वजण', 'Type': 'प्रकार', 'Sort': 'क्रम',
    'Estimate what a Rapido or Uber ride costs to move food between two parts of Belagavi.': 'बेळगावमधील दोन भागांत अन्न नेण्यासाठी Rapido किंवा Uber प्रवासखर्चाचा अंदाज पहा.',
    'Handling-time guidance': 'अन्न हाताळणी वेळ मार्गदर्शन',
    'Notification permission was not granted.': 'सूचना परवानगी दिलेली नाही.',
    'Browser alerts enabled while the app is open.': 'अॅप उघडे असताना ब्राउझर सूचना सुरू आहेत.',
    'Switch to light mode': 'लाइट मोड निवडा', 'Switch to dark mode': 'डार्क मोड निवडा',
    'Where are you in Belagavi?': 'बेळगावमध्ये तुम्ही कुठे आहात?',
    'Reserving food needs a free profile (NGO or person in need). Have surplus to give? Sign up as a market vendor, wedding venue or restaurant. ': 'अन्न आरक्षित करण्यासाठी मोफत प्रोफाइल (NGO किंवा गरजू व्यक्ती) आवश्यक आहे. देण्यासाठी अतिरिक्त अन्न आहे का? बाजार विक्रेता, लग्नस्थळ किंवा रेस्टॉरंट म्हणून नोंदणी करा. ',
    'Try a wider distance, or check back soon – listings appear as markets and wedding venues finish service.': 'अंतर वाढवा किंवा नंतर पुन्हा पहा—बाजार आणि लग्नस्थळांची सेवा संपल्यावर नवीन याद्या दिसतात.',
    'We show food, NGOs, markets and wedding venues near the area you pick.': 'तुम्ही निवडलेल्या परिसरातील जवळचे अन्न, NGO, बाजार आणि लग्नस्थळे दाखवतो.',
    'Area centres are approximate (about 1 km).': 'परिसराची केंद्रे अंदाजे आहेत (सुमारे 1 किमी).',
    'No Belagavi area matches that.': 'बेळगावमधील कोणताही परिसर जुळत नाही.',
    'Locating…': 'ठिकाण शोधत आहे…', 'Already have an account?': 'आधीच खाते आहे?',
    'New here?': 'इथे नवीन आहात?', 'Create an account': 'खाते तयार करा',
    'Forgot your password?': 'पासवर्ड विसरलात?', 'Admin login': 'प्रशासक लॉग इन',
    'Reset your password': 'तुमचा पासवर्ड रीसेट करा', 'Change password': 'पासवर्ड बदला',
    'Current password': 'सध्याचा पासवर्ड', 'New password (8+ characters)': 'नवीन पासवर्ड (किमान 8 अक्षरे)',
    'Confirm new password': 'नवीन पासवर्डची पुष्टी करा', 'Update password': 'पासवर्ड अद्ययावत करा',
    'Edit profile location': 'प्रोफाइलचे ठिकाण संपादित करा', 'Street, house/shop or landmark': 'रस्ता, घर/दुकान किंवा खूण',
    'Save location': 'ठिकाण जतन करा', 'Edit address & location': 'पत्ता आणि ठिकाण संपादित करा',
    'Your account is saved on the server.': 'तुमचे खाते सर्व्हरवर जतन केले आहे.',
    'Log out here and log in again any time, on any phone, with your mobile number and password.': 'कोणत्याही वेळी, कोणत्याही फोनवर तुमचा मोबाइल क्रमांक आणि पासवर्ड वापरून लॉग आउट करा आणि पुन्हा लॉग इन करा.',
    'Log out': 'लॉग आउट', 'Open admin accounts': 'प्रशासक खाती उघडा',
    'Edit food listing': 'अन्नाची यादी संपादित करा', 'Replace food image': 'अन्नाचा फोटो बदला',
    'Total quantity': 'एकूण प्रमाण', 'Price per unit': 'प्रति एकक किंमत',
    'Safe-hours limit': 'सुरक्षित तासमर्यादा', 'Already reserved or picked-up quantity cannot be removed.': 'आरक्षित किंवा पिकअप केलेले प्रमाण काढता येत नाही.',
    'Estimate only, from typical Karnataka city fares.': 'कर्नाटकातील सामान्य शहर भाड्यांवर आधारित अंदाज.',
    'This load is too big for one ride; split it or use a pickup van.': 'हा भार एका प्रवासासाठी मोठा आहे; विभागा किंवा पिकअप व्हॅन वापरा.',
    'Pickup from': 'येथून पिकअप', 'Deliver to': 'येथे पोहोचवा',
    'Load (kg). 1 plate is about 0.4 kg': 'वजन (किलो). 1 ताट सुमारे 0.4 किलो',
    'Room temp / hot': 'खोलीचे तापमान / गरम', 'Fridge / cold': 'फ्रिज / थंड',
    'These are guidelines, not guarantees.': 'ही मार्गदर्शक माहिती आहे, हमी नाही.',
    'Log in as admin': 'प्रशासक म्हणून लॉग इन करा',
    'Share surplus food': 'अतिरिक्त अन्न वाटा', 'Posting as': 'यांच्या नावाने प्रकाशित',
    'Pickup is from your registered location.': 'पिकअप तुमच्या नोंदणीकृत ठिकाणाहून होईल.',
    'Give it away for free': 'मोफत द्या', 'Your own safe-hours limit (optional)': 'तुमची सुरक्षित तासमर्यादा (ऐच्छिक)',
    'Only participants in this completed pickup can rate it. Ratings are not proof of food safety.': 'पूर्ण झालेल्या पिकअपमधील सहभागीच रेटिंग देऊ शकतात. रेटिंग अन्न-सुरक्षिततेचा पुरावा नाही.',
    'Keep feedback respectful and specific.': 'अभिप्राय आदरपूर्वक आणि स्पष्ट ठेवा.',
    'Reservations on my food': 'माझ्या अन्नाची आरक्षणे', 'My listings': 'माझ्या याद्या',
    'You have not shared anything yet. Use the Share food tab.': 'तुम्ही अजून काहीही वाटलेले नाही. अन्न वाटा टॅब वापरा.',
    'You have not reserved any food yet. Find some in the Find food tab.': 'तुम्ही अजून अन्न आरक्षित केलेले नाही. अन्न शोधा टॅबमध्ये पहा.',
    'Take down': 'काढून टाका', 'Delete': 'हटवा', 'Edit': 'संपादित करा',
    'Set your location to see NGOs, markets, wedding venues and restaurants around you.': 'तुमच्या जवळचे NGO, बाजार, लग्नस्थळे आणि रेस्टॉरंट पाहण्यासाठी ठिकाण निवडा.',
    'Could not load the Belagavi area list. Check your connection and reopen this tab.': 'बेळगाव परिसर यादी लोड झाली नाही. कनेक्शन तपासून हा टॅब पुन्हा उघडा.',
    'BhojanChain counts from when the food was cooked (or bought) and applies conservative time limits.': 'अन्न शिजवले (किंवा विकत घेतले) त्या वेळेपासून मोजून BhojanChain सावध वेळमर्यादा लागू करते.',
    'Listings show a live guidance-window countdown; this cannot confirm that food is safe.': 'याद्यांमध्ये मार्गदर्शन कालावधीची थेट उलटी गणना दिसते; यामुळे अन्न सुरक्षित ठरत नाही.',
    'Donors can shorten the limit but never extend it, and listings are hidden when the window expires.': 'दाते वेळमर्यादा कमी करू शकतात, वाढवू शकत नाहीत; मुदत संपल्यावर याद्या लपतात.',
    'Time, storage, temperature and transport all matter.': 'वेळ, साठवण, तापमान आणि वाहतूक महत्त्वाची आहे.',
    'Do not rely on a photo, checklist, smell or taste to prove food is safe; follow local food-safety guidance, and discard food when its handling history is uncertain.': 'फोटो, तपासणी यादी, वास किंवा चव यावरून अन्न सुरक्षित ठरवू नका; स्थानिक अन्न-सुरक्षा मार्गदर्शन पाळा आणि हाताळणीचा इतिहास अनिश्चित असल्यास अन्न टाकून द्या.',
    'No records in this range.': 'या कालावधीत नोंदी नाहीत.',
    'Total donors': 'एकूण दाते', 'Total NGOs': 'एकूण NGO', 'Total listings': 'एकूण याद्या',
    'Completed reservations': 'पूर्ण झालेली आरक्षणे', 'Quantity rescued, by unit': 'एककानुसार वाचवलेले प्रमाण',
    'Completed reservations trend': 'पूर्ण आरक्षणांचा कल',
    'Food distribution by completed reservations': 'पूर्ण आरक्षणांनुसार अन्नवाटप',
    'Rescued food by type and unit': 'प्रकार आणि एककानुसार वाचवलेले अन्न',
    'No completed reservations recorded yet.': 'अद्याप कोणतेही आरक्षण पूर्ण झालेले नाही.',
    'No daily snapshots yet.': 'अद्याप दैनिक अहवाल प्रती नाहीत.',
    'Safety and trust reports': 'सुरक्षा आणि विश्वास अहवाल',
    'No reports.': 'अहवाल नाहीत.', 'No accounts.': 'खाती नाहीत.',
    'Period: daily · report dates use India time.': 'कालावधी: दैनिक · अहवालाच्या तारखा भारतीय वेळेनुसार.',
    'Mark reviewed': 'पुनरावलोकन झाले असे नोंदवा', 'Reported by': 'अहवालकर्ता',
    'Account management': 'खाते व्यवस्थापन', 'Close': 'बंद करा',
    'FREE': 'मोफत', 'Free': 'मोफत', 'Reserved': 'आरक्षित',
    'Confirmed': 'निश्चित', 'Picked up': 'पिकअप झाले', 'Completed': 'पूर्ण झाले',
    'Cancelled': 'रद्द झाले', 'Rated': 'रेटिंग दिले', 'Expired': 'मुदत संपली',
    ' listings near ': ' याद्या जवळ ', ' listings': ' याद्या',
    'left in guidance window': 'मार्गदर्शन कालावधी बाकी', 'guidance window passed': 'मार्गदर्शन कालावधी संपला',
    'Handling guidance expires': 'हाताळणी मार्गदर्शनाची मुदत',
    'kept cold': 'थंड ठेवले', 'room temp / hot-held': 'खोलीचे तापमान / गरम ठेवले',
    'Donor-reported temperature:': 'दात्याने नोंदवलेले तापमान:',
    '(not independently verified).': '(स्वतंत्रपणे पडताळलेले नाही).',
    'Pickup ride estimate': 'पिकअप प्रवासाचा अंदाज',
    'too much load': 'भार जास्त', 'cheapest that fits': 'क्षमतेत बसणारा स्वस्त पर्याय',
    'Saved profile no longer exists. Please log in again.': 'जतन केलेले प्रोफाइल उपलब्ध नाही. कृपया पुन्हा लॉग इन करा.',
  },
};

const originalText = new WeakMap();
const localizedText = new WeakMap();
const originalAttributes = new WeakMap();
const localizedAttributes = new WeakMap();
function localizeRoot(root) {
  if (!root) return;
  const phraseMap = UI_PHRASES[S.language] || {};
  const replacements = Object.entries(phraseMap).sort((a, b) => b[0].length - a[0].length);
  const translate = value => {
    if (phraseMap[value]) return phraseMap[value];
    return replacements.reduce((text, [source, target]) => text.replaceAll(source, target), value);
  };
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  let node;
  while ((node = walker.nextNode())) {
    if (node.parentElement?.closest('[data-no-i18n],script,style')) continue;
    if (node.nodeValue !== localizedText.get(node)) originalText.set(node, node.nodeValue);
    const translated = S.language === 'en' ? originalText.get(node) : translate(originalText.get(node) ?? node.nodeValue);
    if (node.nodeValue !== translated) node.nodeValue = translated;
    localizedText.set(node, translated);
  }
  const attributeElements = [
    ...(root.nodeType === Node.ELEMENT_NODE && root.matches('[placeholder],[title],[aria-label]') ? [root] : []),
    ...$$('[placeholder],[title],[aria-label]', root),
  ];
  attributeElements.forEach(element => {
    let originals = originalAttributes.get(element);
    if (!originals) {
      originals = {};
      originalAttributes.set(element, originals);
    }
    let previous = localizedAttributes.get(element);
    if (!previous) {
      previous = {};
      localizedAttributes.set(element, previous);
    }
    for (const attr of ['placeholder', 'title', 'aria-label']) {
      if (!element.hasAttribute(attr)) continue;
      const current = element.getAttribute(attr);
      if (current !== previous[attr]) originals[attr] = current;
      const translated = S.language === 'en' ? originals[attr] : translate(originals[attr] ?? current);
      element.setAttribute(attr, translated);
      previous[attr] = translated;
    }
  });
}
const localizationObserver = new MutationObserver(records => {
  const roots = new Set();
  for (const record of records) {
    if (record.type === 'characterData' && record.target.parentElement) {
      roots.add(record.target.parentElement);
    }
    for (const node of record.addedNodes) {
      if (node.nodeType === Node.ELEMENT_NODE) roots.add(node);
      else if (node.parentElement) roots.add(node.parentElement);
    }
  }
  roots.forEach(localizeRoot);
});
localizationObserver.observe(document.body, { childList: true, characterData: true, subtree: true });
function notificationText(item) {
  if (S.language === 'en') return { title: item.title, body: item.body };
  const keys = {
    NEW_LISTING: ['newFoodTitle', 'newFoodBody'],
    NEW_RESERVATION: ['reservationTitle', 'reservationBody'],
    CLAIM_CONFIRM: ['confirmedTitle', 'confirmedBody'],
    CLAIM_PICKUP: ['pickedTitle', 'pickedBody'],
    CLAIM_COMPLETE: ['completedTitle', 'completedBody'],
    CLAIM_CANCEL: ['cancelledTitle', 'cancelledBody'],
  }[item.kind];
  return keys ? { title: t(keys[0]), body: t(keys[1]) } : { title: item.title, body: item.body };
}
const freshnessLabel = status => ({
  FRESH: t('windowOpen'), USE_SOON: t('pickupSoon'),
  URGENT: t('windowClosing'), EXPIRED: t('windowExpired'),
}[status] || t('windowExpired'));

/* ------------------------------------------------------------ helpers */
async function api(path, opts = {}) {
  const headers = { 'Content-Type': 'application/json' };
  if (S.me) headers['X-Org-Token'] = S.me.token;
  if (S.admin) headers['X-Admin-Token'] = S.admin;
  let r;
  try { r = await fetch(API + path, { ...opts, headers }); }
  catch { throw new Error('Cannot reach the server. Check your connection.'); }
  if (!r.ok) {
    let m = `Request failed (${r.status})`;
    try { const j = await r.json(); if (j.detail) m = typeof j.detail === 'string' ? j.detail : JSON.stringify(j.detail); } catch { /* keep default */ }
    const orgPath = S.me && path.startsWith(`/orgs/${encodeURIComponent(S.me.id)}/`);
    const missingSavedProfile = Boolean(orgPath && r.status === 404 && m === 'Profile not found');
    if (S.me && !path.startsWith('/login') && (r.status === 401 || missingSavedProfile)) {
      S.me = null;
      store.del('bc_me');
      S.notificationsInitialized = false;
      S.notificationItems = [];
      S.notificationCount = 0;
      updateHeader();
      toast(missingSavedProfile ? 'Saved profile no longer exists. Please log in again.' : 'Please log in again', true);
      if (missingSavedProfile) setTimeout(() => render(), 0);
    }
    throw new Error(missingSavedProfile ? 'Saved profile no longer exists. Please log in again.' : m);
  }
  return r.json();
}
function downloadDailyReportCsv(report) {
  const columns = [
    ['report_date', 'Report date (IST)'],
    ['generated_at', 'Generated at (UTC)'],
    ['new_accounts', 'New accounts'],
    ['new_listings', 'New listings'],
    ['reservations', 'Reservations'],
    ['picked_up', 'Picked up'],
    ['cancelled', 'Cancelled'],
  ];
  const csvCell = value => `"${String(value ?? '').replace(/"/g, '""')}"`;
  const csv = [
    columns.map(([, label]) => csvCell(label)).join(','),
    columns.map(([key]) => csvCell(report[key])).join(','),
  ].join('\r\n');
  const url = URL.createObjectURL(new Blob(['\uFEFF', csv], { type: 'text/csv;charset=utf-8' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = `bhojanchain-daily-report-${report.report_date}.csv`;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
async function downloadDailyReportPdf(reportDate) {
  let response;
  try {
    response = await fetch(`${API}/admin/reports/${encodeURIComponent(reportDate)}/pdf`, {
      headers: { 'X-Admin-Token': S.admin || '' },
    });
  } catch {
    throw new Error('Could not download the daily report. Check your connection and try again.');
  }
  if (!response.ok) {
    let message = `Daily report download failed (${response.status}).`;
    try { message = (await response.json()).detail || message; } catch { /* retain explicit status */ }
    throw new Error(message);
  }
  const url = URL.createObjectURL(await response.blob());
  const link = document.createElement('a');
  link.href = url;
  link.download = `bhojanchain-daily-report-${reportDate}.pdf`;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
function downloadAnalyticsCsv(report) {
  const rows = [['Section', 'Period or food', 'Metric', 'Value', 'Unit']];
  const summary = report.summary;
  for (const [label, value] of [
    ['Total donors', summary.total_donors],
    ['Total NGOs', summary.total_ngos],
    ['Total listings', summary.total_listings],
    ['Completed reservations', summary.completed_reservations],
  ]) rows.push(['All time', '', label, value, '']);
  summary.quantity_rescued_by_unit.forEach(item =>
    rows.push(['All time', '', 'Quantity rescued', item.quantity, item.unit]));
  report.buckets.forEach(bucket => {
    rows.push(['Trend', bucket.period, 'New donors', bucket.new_donors, 'accounts']);
    rows.push(['Trend', bucket.period, 'New NGOs', bucket.new_ngos, 'accounts']);
    rows.push(['Trend', bucket.period, 'New listings', bucket.new_listings, 'listings']);
    rows.push(['Trend', bucket.period, 'Completed reservations', bucket.completed_reservations, 'reservations']);
    bucket.quantity_rescued_by_unit.forEach(item =>
      rows.push(['Trend', bucket.period, 'Quantity rescued', item.quantity, item.unit]));
  });
  report.food_distribution.forEach(item => {
    rows.push(['Food distribution', item.item_key, 'Completed reservations', item.completed_reservations, item.unit]),
    rows.push(['Food distribution', item.item_key, 'Quantity rescued', item.quantity_rescued, item.unit]);
  });
  const csvCell = value => `"${String(value ?? '').replace(/"/g, '""')}"`;
  const csv = rows.map(row => row.map(csvCell).join(',')).join('\r\n');
  const url = URL.createObjectURL(new Blob(['\uFEFF', csv], { type: 'text/csv;charset=utf-8' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = `bhojanchain-${report.period}-analytics.csv`;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
function analyticsBarChart(entries, valueKey, labelFor, title) {
  if (!entries.length) return '<p class="muted small">No records in this range.</p>';
  const width = 640, height = 220, left = 32, bottom = 38, top = 14;
  const plotHeight = height - top - bottom;
  const maxValue = Math.max(1, ...entries.map(entry => Number(entry[valueKey]) || 0));
  const step = (width - left - 12) / entries.length;
  const labelStep = Math.max(1, Math.ceil(entries.length / 8));
  const bars = entries.map((entry, index) => {
    const value = Number(entry[valueKey]) || 0;
    const barHeight = Math.max(value ? 2 : 0, plotHeight * value / maxValue);
    const x = left + index * step + step * 0.16;
    const y = top + plotHeight - barHeight;
    const label = labelFor(entry);
    return `<g><title>${esc(label)}: ${value}</title><rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${Math.max(1, step * 0.68).toFixed(1)}" height="${barHeight.toFixed(1)}" rx="3" class="chart-bar"></rect>${index % labelStep === 0 ? `<text x="${(x + step * 0.34).toFixed(1)}" y="${height - 12}" text-anchor="middle" class="chart-label">${esc(label)}</text>` : ''}</g>`;
  }).join('');
  return `<h4>${esc(title)}</h4><div class="chart-scroll"><svg class="analytics-chart" viewBox="0 0 ${width} ${height}" role="img" aria-label="${esc(title)}">${bars}</svg></div>`;
}
let toastTimer;
function toast(msg, err = false) {
  const t = $('#toast');
  const inDialog = dlg && dlg.open;
  if (inDialog) {
    dlg.prepend(t);
    dlg.scrollTop = 0;
  }
  t.textContent = msg; t.className = 'show' + (err ? ' err' : '');
  clearTimeout(toastTimer);
  toastTimer = err && inDialog ? null : setTimeout(() => { t.className = ''; }, err ? 8000 : 3800);
}
const minsLeft = iso => Math.floor((Date.parse(iso) - Date.now()) / 60000);
function fmtDur(mins) {
  mins = Math.max(0, Math.round(mins));
  if (mins < 60) return `${mins} min`;
  if (mins < 48 * 60) { const h = Math.floor(mins / 60), m = mins % 60; return m ? `${h}h ${m}m` : `${h}h`; }
  return `${Math.round(mins / 1440)} days`;
}
const clock = iso => new Date(iso).toLocaleString([], { hour: 'numeric', minute: '2-digit', ...(minsLeft(iso) > 18 * 60 ? { day: 'numeric', month: 'short' } : {}) });
const phoneLink = p => `tel:${String(p || '').replace(/[^\d+]/g, '')}`;
const num = n => (Math.round(n * 100) / 100).toString();
function freshClass(mins, total) {
  if (mins <= 0) return 'EXPIRED';
  if (mins <= 90) return 'URGENT';
  if (mins <= 360 && (total == null || mins < total * 0.5)) return 'USE_SOON';
  return 'FRESH';
}
// --- Haversine distance algorithm: start ---
const hav = (a, b, c, d) => { const r = Math.PI / 180, dp = (c - a) * r, dl = (d - b) * r;
  const x = Math.sin(dp / 2) ** 2 + Math.cos(a * r) * Math.cos(c * r) * Math.sin(dl / 2) ** 2; return 2 * 6371.0088 * Math.asin(Math.sqrt(x)); };
// --- Haversine distance algorithm: end ---
let areasByName = [];
async function loadAreas() {
  try {
    S.areas = (await api('/areas')).areas;
    areasByName = [...S.areas].sort((a, b) => a.name.localeCompare(b.name));
  } catch {
    S.areas = [];
    areasByName = [];
  }
}
// --- Binary Search algorithm: start ---
function areaByName(name) {
  let low = 0, high = areasByName.length - 1;
  while (low <= high) {
    const middle = Math.floor((low + high) / 2);
    const comparison = areasByName[middle].name.localeCompare(name);
    if (comparison === 0) return areasByName[middle];
    if (comparison < 0) low = middle + 1;
    else high = middle - 1;
  }
  return undefined;
}
// --- Binary Search algorithm: end ---
// --- Linear nearest-area search: start ---
function nearestArea(lat, lng) {
  let best = null, bd = Infinity;
  for (const a of S.areas) { const d = hav(lat, lng, a.lat, a.lng); if (d < bd) { bd = d; best = a; } }
  return best ? { area: best, km: bd } : null;
}
// --- Linear nearest-area search: end ---

/* ------------------------------------------------------------ ride cost estimate (Rapido / Uber style) */
/* Edit these numbers to match the fares you see in the apps in Belagavi. Fare = base (covers baseKm) + perKm beyond it + booking fee. */
const RIDE = [
  { key: 'rapido_bike', name: 'Rapido Bike', icon: '🏍️', base: 25, baseKm: 2, perKm: 8, fee: 5, maxKg: 15 },
  { key: 'rapido_auto', name: 'Rapido Auto', icon: '🛺', base: 35, baseKm: 2, perKm: 16, fee: 5, maxKg: 100 },
  { key: 'uber_auto', name: 'Uber Auto', icon: '🛺', base: 40, baseKm: 2, perKm: 17, fee: 6, maxKg: 100 },
  { key: 'uber_go', name: 'Uber Go (cab)', icon: '🚕', base: 60, baseKm: 2, perKm: 13, fee: 8, maxKg: 120 },
];
const ROAD_FACTOR = 1.35; // road distance is longer than the straight line
const KG_PER = { kg: 1, litres: 1, plates: 0.4, pieces: 0.08 };
const toKg = (q, u) => q * (KG_PER[u] || 1);
const roadKm = (a, b, c, d) => Math.max(0.5, hav(a, b, c, d) * ROAD_FACTOR);
const round5 = x => Math.max(5, Math.round(x / 5) * 5);
function rideFares(km) {
  return RIDE.map(r => { const f = r.base + Math.max(0, km - r.baseKm) * r.perKm + r.fee; return { ...r, lo: round5(f * 0.9), hi: round5(f * 1.2) }; });
}
// --- Greedy ride-selection algorithm: start ---
function greedyBestRide(fares, kg) {
  let best = null;
  for (const fare of fares) {
    if (kg <= fare.maxKg && (!best || fare.lo < best.lo)) best = fare;
  }
  return best;
}
// --- Greedy ride-selection algorithm: end ---
function rideHTML(km, kg) {
  const fares = rideFares(km), best = greedyBestRide(fares, kg);
  return `<div class="ride"><div class="small"><b>🛵 Pickup ride estimate</b> · ${km.toFixed(1)} km by road · about ${kg < 10 ? kg.toFixed(1) : Math.round(kg)} kg</div>
    <table>${fares.map(f => `<tr class="${best && best.key === f.key ? 'best' : ''}"><td>${f.icon} ${f.name}</td><td>₹${f.lo}–${f.hi}</td><td class="hint">${kg > f.maxKg ? 'too much load' : best && best.key === f.key ? 'cheapest that fits' : 'fits'}</td></tr>`).join('')}</table>
    <p class="hint" style="margin:6px 0 0">Estimate only, from typical Karnataka city fares. Rapido and Uber do not publish rate cards and prices change with time and demand, so check the app for the real fare.${best ? '' : ' This load is too big for one ride; split it or use a pickup van.'}</p></div>`;
}
const myPoint = () => (S.me && S.me.lat != null ? { lat: S.me.lat, lng: S.me.lng } : S.loc);
function rideBlock(lat, lng, kg) {
  const o = myPoint(); if (!o || lat == null) return '';
  return rideHTML(roadKm(o.lat, o.lng, lat, lng), kg);
}

const isDonor = () => S.me && KIND[S.me.kind]?.donor;

const dlg = $('#dlg');
function openDlg(html) {
  $('#dlgBody').innerHTML = html;
  localizeRoot($('#dlgBody'));
  if (!dlg.open) {
    dlg.prepend($('#toast'));
    dlg.showModal();
    dlg.scrollTop = 0;
  }
  return $('#dlgBody');
}
function closeDlg() {
  if (dlg.open) {
    const t = $('#toast');
    clearTimeout(toastTimer);
    toastTimer = null;
    t.className = '';
    if (t.parentElement === dlg) document.body.append(t);
    dlg.close();
  }
}
dlg.addEventListener('click', e => { if (e.target === dlg) closeDlg(); });

function updateHeader() {
  $('#locLabel').textContent = S.loc ? S.loc.label : t('location');
  $('#meLabel').textContent = S.me ? `${KIND[S.me.kind].icon} ${S.me.name}` : 'Log in / Sign up';
  $('#languageSelect').value = S.language;
  $('#languageSelect').setAttribute('aria-label', t('language'));
  $('#notificationsBtn').title = t('notifications');
  $('#notificationsBtn').setAttribute('aria-label', t('notifications'));
  const count = $('#notificationCount');
  count.textContent = String(S.notificationCount);
  count.hidden = !S.notificationCount;
  document.documentElement.lang = S.language;
  const tabs = {
    find: t('find'), share: t('share'), activity: t('activity'),
    network: t('network'), ride: t('ride'), guide: t('guide'), impact: t('impact'),
  };
  $$('#tabs [data-tab]').forEach(button => { button.textContent = tabs[button.dataset.tab]; });
  localizeRoot(document.body);
}
$('#languageSelect').onchange = () => {
  S.language = $('#languageSelect').value;
  store.set('bc_language', S.language);
  updateHeader();
  render();
};
$('#notificationsBtn').onclick = openNotifications;
async function refreshNotifications() {
  if (!S.me) {
    S.notificationItems = [];
    S.notificationCount = 0;
    updateHeader();
    return;
  }
  const result = await api(`/orgs/${encodeURIComponent(S.me.id)}/notifications`);
  const items = result.items || [];
  if (!S.notificationsInitialized) {
    S.seenNotifications = new Set(items.map(item => item.id));
    S.notificationsInitialized = true;
  } else {
    for (const item of items) {
      if (!S.seenNotifications.has(item.id) && 'Notification' in window && Notification.permission === 'granted') {
        const message = notificationText(item);
        const notice = new Notification(message.title, { body: message.body, icon: '/icon-192.png' });
        notice.onclick = () => window.focus();
      }
      S.seenNotifications.add(item.id);
    }
  }
  S.notificationItems = items;
  S.notificationCount = result.unread_count || 0;
  S.notificationError = '';
  updateHeader();
}
async function openNotifications() {
  if (!S.me) return openLogin();
  try {
    await refreshNotifications();
    const b = openDlg(`<h2>🔔 ${esc(t('notifications'))}</h2>
      <div class="row wrap notification-controls"><p class="hint">${esc(t('notificationIntro'))}</p>
        <button class="btn ghost sm" id="enableAlerts">${'Notification' in window && Notification.permission === 'granted' ? esc(t('alertsEnabled')) : esc(t('enableAlerts'))}</button>
      </div>
      <div class="notification-list">${S.notificationItems.length ? S.notificationItems.map(item => {
        const message = notificationText(item);
        return `<article class="notification-item ${item.read_at ? '' : 'unread'}">
        <div class="row"><b>${esc(message.title)}</b><span class="hint">${esc(new Date(item.created_at).toLocaleString())}</span></div>
        <p class="small">${esc(message.body)}</p>
        <div class="row wrap">
          ${item.listing_id ? `<button class="btn ghost sm" data-view-food="${esc(item.id)}">${esc(t('viewNearbyFood'))}</button>` : ''}
          ${!item.read_at ? `<button class="btn ghost sm" data-read-notification="${esc(item.id)}">${esc(t('markRead'))}</button>` : `<span class="hint">${esc(t('markRead'))}</span>`}
        </div></article>`;
      }).join('') : `<p class="empty">${esc(t('allCaughtUp'))}</p>`}</div>
      <p style="text-align:right;margin-bottom:0"><button class="btn" id="closeNotifications">Done</button></p>`);
    $('#closeNotifications', b).onclick = closeDlg;
    $('#enableAlerts', b).onclick = async () => {
      if (!('Notification' in window)) return toast('This browser does not support desktop notifications.', true);
      try {
        const permission = await Notification.requestPermission();
        toast(permission === 'granted' ? 'Browser alerts enabled while the app is open.' : 'Browser notification permission was not granted.', permission !== 'granted');
        renderNotificationDialog();
      } catch (error) {
        toast(`Could not enable browser alerts: ${error.message}`, true);
      }
    };
    $$('[data-read-notification]', b).forEach(button => button.onclick = async () => {
      try {
        await api(`/orgs/${encodeURIComponent(S.me.id)}/notifications/${encodeURIComponent(button.dataset.readNotification)}/read`, { method: 'PUT' });
        await refreshNotifications();
        renderNotificationDialog();
      } catch (error) { toast(error.message, true); }
    });
    $$('[data-view-food]', b).forEach(button => button.onclick = async () => {
      try {
        await api(`/orgs/${encodeURIComponent(S.me.id)}/notifications/${encodeURIComponent(button.dataset.viewFood)}/read`, { method: 'PUT' });
        await refreshNotifications();
        closeDlg();
        S.tab = 'find'; syncTabs(); render();
      } catch (error) { toast(error.message, true); }
    });
  } catch (error) {
    toast(error.message, true);
  }
}
function renderNotificationDialog() {
  const b = $('#dlgBody');
  if (!dlg.open || !b) return;
  openNotifications();
}
function applyTheme(theme) {
  document.documentElement.dataset.theme = theme;
  const dark = theme === 'dark';
  const label = `Switch to ${dark ? 'light' : 'dark'} mode`;
  $('#themeBtn').innerHTML = `<span aria-hidden="true">${dark ? '☀️' : '🌙'}</span>`;
  $('#themeBtn').setAttribute('aria-label', label);
  $('#themeBtn').title = label;
  localizeRoot($('#themeBtn'));
  $('meta[name="theme-color"]').content = dark ? '#0f1712' : '#1f6f3f';
}
applyTheme(S.theme || (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'));
$('#themeBtn').onclick = () => {
  S.theme = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
  store.set('bc_theme', S.theme);
  applyTheme(S.theme);
};

/* ------------------------------------------------------------ freshness widget */
function freshHTML(l) {
  const mins = minsLeft(l.expires_at), cls = freshClass(mins, l.total_shelf_minutes);
  const pct = Math.max(0, Math.min(100, (mins / Math.max(1, l.total_shelf_minutes)) * 100));
  const storage = l.storage === 'COLD' ? '❄️ kept cold' : '🌡️ room temp / hot-held';
  return `<div class="fresh ${cls}" data-exp="${esc(l.expires_at)}" data-total="${l.total_shelf_minutes}">
    <div class="t"><span class="lbl">${freshnessLabel(cls)}</span><span class="left">${mins > 0 ? fmtDur(mins) + ' of guidance window left' : 'Past guidance window'}</span></div>
    <div class="bar"><i style="width:${pct}%"></i></div>
    <div class="hint">Handling guidance expires <b>${esc(clock(l.expires_at))}</b> · ${storage}</div></div>`;
}
function safetyScreenHTML(l) {
  const screen = l.safety_screening;
  if (!screen) return '';
  const complete = screen.status === 'CHECKLIST_RECORDED';
  return `<div class="safety-note ${complete ? 'complete' : 'review'}">
    <b>${complete ? t('checklistComplete') : t('checklistReview')}</b>
    <div class="hint">${complete ? t('checklistConfirmed') : t('checklistMissing')}
      ${screen.temperature_c != null ? `<br>Donor-reported temperature: ${esc(screen.temperature_c)}°C (not independently verified).` : ''}
    </div><span class="hint">${t('checklistDisclaimer')}</span>
  </div>`;
}
function tick() {
  $$('.fresh[data-exp]').forEach(el => {
    const mins = minsLeft(el.dataset.exp), total = +el.dataset.total, cls = freshClass(mins, total);
    el.className = `fresh ${cls}`;
    $('.lbl', el).textContent = freshnessLabel(cls);
    $('.left', el).textContent = mins > 0 ? fmtDur(mins) + ' of guidance window left' : 'Past guidance window';
    $('.bar i', el).style.width = Math.max(0, Math.min(100, mins / Math.max(1, total) * 100)) + '%';
    if (mins <= 0) $$('[data-reserve]', el.closest('.card')).forEach(b => { b.disabled = true; b.textContent = 'Expired'; });
  });
}
setInterval(tick, 20000);

/* ------------------------------------------------------------ location */
function setLoc(lat, lng, label, then) {
  S.loc = { lat, lng, label }; store.set('bc_loc', S.loc); updateHeader(); closeDlg();
  if (then) then(); else render();
}
function openLoc(then) {
  const b = openDlg(`<h2>📍 Where are you in Belagavi?</h2>
    <p class="muted small">We show food, NGOs, markets and wedding venues near the area you pick.</p>
    <button class="btn" id="gps" style="width:100%">Use my current location</button>
    <div class="f" style="margin:14px 0 6px"><label for="q">Search your area</label><input id="q" placeholder="e.g. Tilakwadi" autocomplete="off"></div>
    <div class="badges" id="areaList"></div>
    <p class="hint">Area centres are approximate (about 1 km).</p>
    <p style="text-align:right;margin:14px 0 0"><button class="btn ghost sm" id="cancelLoc">Cancel</button></p>`);
  $('#cancelLoc', b).onclick = closeDlg;
  const draw = () => {
    const q = $('#q', b).value.trim().toLowerCase(), list = S.areas.filter(a => [a.name, ...(a.aliases || [])].some(n => n.toLowerCase().includes(q)));
    $('#areaList', b).innerHTML = list.length ? list.map(a => `<button class="btn ghost sm" data-a="${esc(a.name)}">${esc(a.name)}</button>`).join('')
      : `<p class="muted small">${S.areas.length ? 'No Belagavi area matches that.' : 'Could not load the area list. Check your connection and reopen this.'}</p>`;
    $$('[data-a]', b).forEach(btn => btn.onclick = () => { const a = areaByName(btn.dataset.a); setLoc(a.lat, a.lng, a.name, then); });
  };
  $('#q', b).oninput = draw; draw();
  $('#gps', b).onclick = () => {
    if (!navigator.geolocation) return toast('Your browser does not support location', true);
    $('#gps', b).textContent = 'Locating…';
    navigator.geolocation.getCurrentPosition(pos => {
      const { latitude: la, longitude: lo } = pos.coords, n = nearestArea(la, lo);
      if (!n || n.km > 15) { $('#gps', b).textContent = 'Use my current location'; return toast('You seem to be outside Belagavi. Pick an area from the list.', true); }
      setLoc(la, lo, n.area.name, then);
    }, () => { $('#gps', b).textContent = 'Use my current location'; toast('Could not get your location. Pick your area from the list.', true); },
    { enableHighAccuracy: true, timeout: 10000 });
  };
}
function ensureLoc(then) { S.loc ? then() : openLoc(then); }

/* ------------------------------------------------------------ sign up / profile */
function openSignup() {
  (() => {
    let kind = 'NGO';
    const b = openDlg(`<h2>Join BhojanChain</h2>
      <form id="su"><p class="small" style="margin-top:0"><b>Who are you?</b></p>
      <div class="seg" id="kinds">${Object.entries(KIND).map(([k, v]) => `<button type="button" data-k="${k}" class="${k === kind ? 'on' : ''}"><span style="font-size:1.4rem">${v.icon}</span><br><b>${v.label}</b><br><span class="hint">${v.donor ? 'I have surplus food to give' : 'I need food'}</span></button>`).join('')}</div>
      <div class="f" style="margin-top:14px"><label for="n">Name</label><input id="n" required minlength="2" maxlength="80" placeholder="Shop, venue, NGO or your name"></div>
      <div class="f"><label for="p">Mobile number</label><input id="p" required type="tel" minlength="10" maxlength="20" pattern="(?:\\+?91(?: |-)?|0)?[6-9][0-9]{4}(?: |-)?[0-9]{5}" title="Enter a valid 10-digit Indian mobile number." autocomplete="tel" placeholder="+91 98xxxxxxxx"></div>
      <div class="f"><label for="pw">Create a password (6+ characters)</label><input id="pw" required type="password" minlength="6" maxlength="72" pattern="(?=.*[A-Z])(?=.*[a-z])(?=.*[0-9])(?=.*[^A-Za-z0-9\\s]).{6,72}" title="Include an uppercase letter, a lowercase letter, a number, and a symbol." autocomplete="new-password"><span class="hint">Include an uppercase letter, a lowercase letter, a number, and a symbol.</span></div>
      <div class="f"><label for="ar">Area of Belagavi</label><select id="ar" required><option value="">Choose your area…</option>${S.areas.map(a => `<option ${S.loc && S.loc.label === a.name ? 'selected' : ''}>${esc(a.name)}</option>`).join('')}</select></div>
      <div class="f"><label for="a" id="aLbl">Address (optional)</label><input id="a" maxlength="120" placeholder="Shop / house no., street, nearest landmark"></div>
      <div class="f"><label for="pin">PIN code (optional)</label><input id="pin" inputmode="numeric" maxlength="6" pattern="[1-9][0-9]{5}" title="Please enter a valid 6-digit PIN code." placeholder="590006"><span class="hint" id="pinHelp">A supplied PIN is checked against India Post and must belong to the selected Belagavi area.</span></div>
      <p class="hint">Your selected area is used for nearby listings and approximate distance calculations.</p>
      <p class="hint" id="privacy"></p>
      <div class="row"><button type="button" class="btn ghost" id="cx">Cancel</button><button class="btn">Create profile</button></div>
      <p class="small" style="text-align:center;margin:12px 0 0">Already have an account? <a href="#" id="toLogin">Log in</a></p></form>`);
    $('#toLogin', b).onclick = e => { e.preventDefault(); openLogin(); };
    const refresh = () => {
      $$('#kinds button', b).forEach(x => x.classList.toggle('on', x.dataset.k === kind));
      $('#aLbl', b).textContent = KIND[kind].donor ? 'Pickup address (shown to receivers)' : 'Address (optional)';
      $('#a', b).required = KIND[kind].donor;
      $('#privacy', b).textContent = kind === 'INDIVIDUAL' ? 'Your phone number is only shared with a donor after you reserve food from them.' : '';
    };
    $$('#kinds button', b).forEach(x => x.onclick = () => { kind = x.dataset.k; refresh(); });
    refresh();
    $('#cx', b).onclick = closeDlg;
    $('#pin', b).oninput = () => {
      const valid = !$('#pin', b).value || /^[1-9]\d{5}$/.test($('#pin', b).value);
      $('#pin', b).setCustomValidity(valid ? '' : 'Please enter a valid 6-digit PIN code.');
    };
    $('#p', b).oninput = () => {
      const valid = /^(?:(?:\+?91|0)[ -]?)?[6-9](?:[ -]?\d){9}$/.test($('#p', b).value.trim());
      $('#p', b).setCustomValidity(valid ? '' : 'Enter a valid 10-digit Indian mobile number.');
    };
    $('#su', b).onsubmit = async e => {
      e.preventDefault();
      try {
        const area = $('#ar', b).value;
        const body = { name: $('#n', b).value, kind, phone: $('#p', b).value, password: $('#pw', b).value, area, address: $('#a', b).value, pincode: $('#pin', b).value.trim() || null };
        const o = await api('/orgs', { method: 'POST', body: JSON.stringify(body) });
        startSession(o, area);
        updateHeader(); closeDlg(); toast(`Welcome, ${o.name}!`); S.tab = KIND[kind].donor ? 'share' : 'find'; syncTabs(); render();
      } catch (err) { toast(err.message, true); }
    };
  })();
}
function startSession(o, area) {
  S.me = { id: o.id, token: o.token, name: o.name, kind: o.kind, phone: o.phone, lat: o.lat, lng: o.lng, area: o.area || area || '', pincode: o.pincode || '', address: o.address, must_change_password: Boolean(o.must_change_password) }; store.set('bc_me', S.me);
  S.notificationsInitialized = false;
  S.seenNotifications = new Set();
  if (!S.loc) { S.loc = { lat: o.lat, lng: o.lng, label: area || (nearestArea(o.lat, o.lng) || { area: { name: 'Belagavi' } }).area.name }; store.set('bc_loc', S.loc); }
}
function openLogin() {
  const b = openDlg(`<h2>Log in</h2>
    <form id="li"><div class="f"><label for="lp">Mobile number</label><input id="lp" required type="tel" pattern="(?:\\+?91(?: |-)?|0)?[6-9][0-9]{4}(?: |-)?[0-9]{5}" title="Enter a valid 10-digit Indian mobile number." autocomplete="tel" placeholder="+91 98xxxxxxxx"></div>
      <div class="f"><label for="lw">Password</label><input id="lw" required type="password" autocomplete="current-password"></div>
      <div class="row"><button type="button" class="btn ghost" id="cx">Cancel</button><button class="btn" id="lgo">Log in</button></div>
      <p class="small" style="text-align:center;margin:12px 0 0">New here? <a href="#" id="toSignup">Create an account</a></p>
      <p class="hint" style="text-align:center"><a href="#" id="forgotPassword">Forgot your password?</a></p>
      <p class="small" style="text-align:center"><a href="#" id="toAdmin">Admin login</a></p></form>`);
  $('#cx', b).onclick = closeDlg;
  $('#toSignup', b).onclick = e => { e.preventDefault(); openSignup(); };
  $('#toAdmin', b).onclick = e => { e.preventDefault(); openAdminLogin(); };
  $('#forgotPassword', b).onclick = e => { e.preventDefault(); openPasswordHelp(); };
  $('#li', b).onsubmit = async e => {
    e.preventDefault(); $('#lgo', b).disabled = true;
    try {
      const body = { phone: $('#lp', b).value.trim(), password: $('#lw', b).value };
      const o = await api('/login', { method: 'POST', body: JSON.stringify(body) });
      startSession(o); updateHeader(); closeDlg();
      S.tab = KIND[o.kind].donor ? 'activity' : 'find'; syncTabs(); render();
      if (o.must_change_password) {
        toast('Choose a new password before continuing.', true);
        openChangePassword();
      } else toast(`Welcome back, ${o.name}!`);
    } catch (err) { toast(err.message, true); $('#lgo', b).disabled = false; }
  };
}
function openPasswordHelp() {
  const b = openDlg(`<h2>Reset your password</h2>
    <p>Contact the BhojanChain administrator and provide your registered mobile number. After confirming your identity, the administrator can issue a one-time temporary password from <b>Admin → Accounts</b>.</p>
    <p class="hint">After signing in with the temporary password, you must choose a new password before using the account.</p>
    <p style="text-align:right;margin-bottom:0"><button class="btn ghost" id="cx">Close</button></p>`);
  $('#cx', b).onclick = closeDlg;
}
function openChangePassword() {
  const b = openDlg(`<h2>Change password</h2>
    <form id="changePassword">
      <div class="f"><label for="currentPassword">Current password</label><input id="currentPassword" type="password" required autocomplete="current-password"></div>
      <div class="f"><label for="newPassword">New password (8+ characters)</label><input id="newPassword" type="password" minlength="8" maxlength="72" pattern="(?=.*[A-Z])(?=.*[a-z])(?=.*[0-9])(?=.*[^A-Za-z0-9\\s]).{8,72}" title="Include an uppercase letter, a lowercase letter, a number, and a symbol." required autocomplete="new-password"><span class="hint">Include an uppercase letter, a lowercase letter, a number, and a symbol.</span></div>
      <div class="f"><label for="confirmPassword">Confirm new password</label><input id="confirmPassword" type="password" minlength="8" maxlength="72" pattern="(?=.*[A-Z])(?=.*[a-z])(?=.*[0-9])(?=.*[^A-Za-z0-9\\s]).{8,72}" title="Include an uppercase letter, a lowercase letter, a number, and a symbol." required autocomplete="new-password"></div>
      <div class="row"><button type="button" class="btn ghost" id="cx">Cancel</button><button class="btn">Update password</button></div>
    </form>`);
  $('#cx', b).onclick = closeDlg;
  $('#changePassword', b).onsubmit = async event => {
    event.preventDefault();
    const newPassword = $('#newPassword', b).value;
    if (newPassword !== $('#confirmPassword', b).value) return toast('The new passwords do not match.', true);
    try {
      const result = await api(`/orgs/${encodeURIComponent(S.me.id)}/password`, {
        method: 'POST',
        body: JSON.stringify({ current_password: $('#currentPassword', b).value, new_password: newPassword }),
      });
      S.me.token = result.token;
      S.me.must_change_password = false;
      store.set('bc_me', S.me);
      closeDlg();
      toast('Password updated. Other sessions have been signed out.');
    } catch (error) {
      toast(error.message, true);
    }
  };
}
function openEditProfile() {
  if (!S.me) return openLogin();
  const parts = (S.me.address || '').split(',').map(part => part.trim()).filter(Boolean);
  if (parts.length && /^Belagavi(?:\s+[1-9]\d{5})?$/i.test(parts.at(-1))) parts.pop();
  if (parts.length && parts.at(-1).toLowerCase() === (S.me.area || '').toLowerCase()) parts.pop();
  const street = parts.join(', ');
  const startArea = areaByName(S.me.area) || nearestArea(S.me.lat, S.me.lng)?.area || S.areas[0];
  const b = openDlg(`<h2>Edit profile location</h2>
    <form id="editProfile">
      <div class="f"><label for="profileArea">Area of Belagavi</label><select id="profileArea" required>${S.areas.map(area => `<option value="${esc(area.name)}" ${area.name === startArea?.name ? 'selected' : ''}>${esc(area.name)}</option>`).join('')}</select></div>
      <div class="f"><label for="profileAddress">Street, house/shop or landmark</label><input id="profileAddress" maxlength="200" value="${esc(street)}" placeholder="Street or nearest landmark"></div>
      <div class="f"><label for="profilePin">PIN code (optional)</label><input id="profilePin" inputmode="numeric" maxlength="6" pattern="[1-9][0-9]{5}" value="${esc(S.me.pincode || '')}" title="Please enter a valid 6-digit PIN code."><span class="hint">A supplied PIN is checked against India Post and must belong to the selected Belagavi area.</span></div>
      <p class="hint">Changing the area uses its approximate centre for nearby listings and distance calculations.</p>
      <div class="row"><button type="button" class="btn ghost" id="profileCancel">Cancel</button><button class="btn" id="profileSave">Save location</button></div>
    </form>`);
  const form = $('#editProfile', b);
  let selectedLocation = { lat: S.me.lat, lng: S.me.lng, area: startArea?.name };
  $('#profileArea', b).onchange = () => {
    const area = areaByName($('#profileArea', b).value);
    if (!area) return toast('Choose a valid Belagavi area.', true);
    selectedLocation = { lat: area.lat, lng: area.lng, area: area.name };
  };
  $('#profilePin', b).oninput = () => {
    const value = $('#profilePin', b).value;
    $('#profilePin', b).setCustomValidity(!value || /^[1-9]\d{5}$/.test(value) ? '' : 'Please enter a valid 6-digit PIN code.');
  };
  $('#profileCancel', b).onclick = closeDlg;
  form.onsubmit = async event => {
    event.preventDefault();
    if (!form.reportValidity()) return;
    const area = areaByName($('#profileArea', b).value);
    if (!area) return toast('Choose a valid Belagavi area.', true);
    const location = selectedLocation.area === area.name
      && Number.isFinite(selectedLocation.lat) && Number.isFinite(selectedLocation.lng)
      ? selectedLocation
      : area;
    const save = $('#profileSave', b);
    save.disabled = true;
    try {
      const result = await api(`/orgs/${encodeURIComponent(S.me.id)}/profile`, {
        method: 'PUT',
        body: JSON.stringify({
          area: $('#profileArea', b).value,
          address: $('#profileAddress', b).value.trim(),
          pincode: $('#profilePin', b).value.trim() || null,
          lat: location.lat,
          lng: location.lng,
        }),
      });
      S.me = { ...S.me, ...result };
      S.loc = { lat: result.lat, lng: result.lng, label: result.area };
      store.set('bc_me', S.me);
      store.set('bc_loc', S.loc);
      updateHeader();
      closeDlg();
      toast('Profile address and location updated.');
      render();
    } catch (error) {
      toast(error.message, true);
      save.disabled = false;
    }
  };
}
function openProfile() {
  if (!S.me) return openSignup();
  const b = openDlg(`<h2>${KIND[S.me.kind].icon} ${esc(S.me.name)}</h2>
    <p class="muted">${KIND[S.me.kind].label} · ${esc(S.me.phone)}${S.me.address ? '<br>📍 ' + esc(S.me.address) : ''}</p>
    <p class="hint">Your account is saved on the server. Log out here and log in again any time, on any phone, with your mobile number and password.</p>
    <p class="row wrap"><button class="btn ghost sm" id="editProfile">Edit address &amp; location</button><button class="btn ghost sm" id="changePassword">Change password</button></p>
    ${S.admin ? '<p><button class="btn ghost sm" id="adminPanel">Open admin accounts</button></p>' : ''}
    <div class="row"><button class="btn ghost" id="cx">Close</button><button class="btn danger" id="out">Log out</button></div>`);
  $('#cx', b).onclick = closeDlg;
  $('#editProfile', b).onclick = openEditProfile;
  $('#changePassword', b).onclick = openChangePassword;
  if ($('#adminPanel', b)) $('#adminPanel', b).onclick = openAdminPanel;
  $('#out', b).onclick = () => {
    S.me = null; store.del('bc_me');
    S.notificationsInitialized = false;
    S.notificationItems = [];
    S.notificationCount = 0;
    S.loc = null; store.del('bc_loc');
    updateHeader(); closeDlg(); render(); toast('Logged out; choose your location');
    openLoc();
  };
}

function openAdminLogin() {
  const b = openDlg(`<h2>Admin login</h2>
    <form id="al">
      <div class="f"><label for="au">Admin username</label><input id="au" required autocomplete="username"></div>
      <div class="f"><label for="aw">Password</label><input id="aw" required type="password" autocomplete="current-password"></div>
      <div class="row"><button type="button" class="btn ghost" id="cx">Cancel</button><button class="btn">Log in as admin</button></div>
    </form>`);
  $('#cx', b).onclick = closeDlg;
  $('#al', b).onsubmit = async e => {
    e.preventDefault();
    try {
      const r = await api('/admin/login', { method: 'POST', body: JSON.stringify({ username: $('#au', b).value, password: $('#aw', b).value }) });
      S.admin = r.token; store.set('bc_admin', S.admin);
      closeDlg(); await openAdminPanel();
    } catch (err) { toast(err.message, true); }
  };
}

async function openAdminPanel(period = 'daily') {
  if (!S.admin) return openAdminLogin();
  try {
    const [accounts, reports, analytics, catalog, flags] = await Promise.all([
      api('/admin/accounts'),
      api('/admin/reports'),
      api(`/admin/analytics?period=${encodeURIComponent(period)}`),
      api('/catalog'),
      api('/admin/flags'),
    ]);
    const totalQuantity = analytics.summary.quantity_rescued_by_unit
      .map(item => `${num(item.quantity)} ${esc(item.unit)}`).join(' · ') || '0';
    const foodLabels = new Map(catalog.items.map(item => [item.key, item.label]));
    const distribution = analytics.food_distribution.map(item => ({
      ...item,
      chart_label: foodLabels.get(item.item_key) || item.item_key,
    }));
    const b = openDlg(`<h2>Admin · Accounts &amp; analytics</h2>
      <p class="muted small">${accounts.length} registered account${accounts.length === 1 ? '' : 's'}</p>
      <div class="row wrap analytics-controls">
        <label for="analyticsPeriod"><b>Report range</b></label>
        <select id="analyticsPeriod" aria-label="Analytics period">
          <option value="daily" ${period === 'daily' ? 'selected' : ''}>Daily · 30 days</option>
          <option value="weekly" ${period === 'weekly' ? 'selected' : ''}>Weekly · 12 weeks</option>
          <option value="monthly" ${period === 'monthly' ? 'selected' : ''}>Monthly · 12 months</option>
          <option value="yearly" ${period === 'yearly' ? 'selected' : ''}>Yearly · 5 years</option>
        </select>
        <button class="btn ghost sm" id="analyticsCsv">Export analytics CSV</button>
      </div>
      <p class="hint">Period: ${esc(analytics.range_start)} to ${esc(analytics.range_end_exclusive)} (end date excluded, ${esc(analytics.timezone)}).</p>
      <div class="analytics-metrics">
        <div class="card"><b>${analytics.summary.total_donors}</b><span>Total donors</span></div>
        <div class="card"><b>${analytics.summary.total_ngos}</b><span>Total NGOs</span></div>
        <div class="card"><b>${analytics.summary.total_listings}</b><span>Total listings</span></div>
        <div class="card"><b>${analytics.summary.completed_reservations}</b><span>Completed reservations</span></div>
        <div class="card"><b>${totalQuantity}</b><span>Quantity rescued, by unit</span></div>
      </div>
      <div class="analytics-charts">
        <section class="card">${analyticsBarChart(analytics.buckets, 'completed_reservations', row => row.period, 'Completed reservations trend')}</section>
        <section class="card">${analyticsBarChart(distribution, 'completed_reservations', row => `${row.chart_label} (${row.unit})`, 'Food distribution by completed reservations')}</section>
      </div>
      <h3>Rescued food by type and unit</h3>
      ${analytics.food_distribution.length ? `<div class="tablewrap"><table><thead><tr><th>Food</th><th>Unit</th><th>Completed reservations</th><th>Quantity rescued</th></tr></thead><tbody>
        ${analytics.food_distribution.map(item => `<tr><td>${esc(foodLabels.get(item.item_key) || item.item_key)}</td><td>${esc(item.unit)}</td><td>${item.completed_reservations}</td><td>${num(item.quantity_rescued)}</td></tr>`).join('')}
      </tbody></table></div>` : '<p class="muted small">No completed reservations recorded yet.</p>'}
      <h3>Daily report snapshots</h3>
      <p class="hint">Period: daily · report dates use India time.</p>
      <div class="admin-reports">
        ${reports.map(r => `<div class="card"><b>${esc(r.report_date)} (IST)</b>
          <div class="hint">New accounts: ${r.new_accounts} · New listings: ${r.new_listings}<br>
            Reservations: ${r.reservations} · Picked up: ${r.picked_up} · Cancelled: ${r.cancelled}</div>
          <div class="row wrap"><button class="btn sm" data-report-pdf="${esc(r.report_date)}">Download daily PDF</button>
            <button class="btn ghost sm" data-report-download="${esc(r.report_date)}">Download daily CSV</button></div></div>`).join('') || '<p class="muted">No daily snapshots yet.</p>'}
      </div>
      <h3>Safety and trust reports (${flags.filter(flag => flag.status === 'OPEN').length} open)</h3>
      <div class="admin-accounts">
        ${flags.map(flag => `<article class="card moderation-item"><div class="row wrap"><b>${esc(flag.subject_title)}</b><span class="badge ${flag.status === 'OPEN' ? 'badge-warning' : ''}">${esc(flag.status)}</span></div>
          <div class="hint">Reported by ${esc(flag.reporter_name)} · ${esc(flag.reason)} · ${esc(new Date(flag.created_at).toLocaleString())}</div>
          ${flag.rating_comment ? `<blockquote class="small">${esc(flag.rating_comment)}</blockquote>` : ''}
          ${flag.details ? `<p class="small">${esc(flag.details)}</p>` : ''}
          ${flag.status === 'OPEN' ? `<button class="btn ghost sm" data-resolve-flag="${esc(flag.id)}">Mark reviewed</button>` : ''}</article>`).join('') || '<p class="muted">No reports.</p>'}
      </div>
      <h3>Account management</h3>
      <div class="admin-accounts">
        ${accounts.map(a => `<div class="card" style="margin:8px 0"><b>${esc(a.name)}</b> · ${esc(KIND[a.kind]?.label || a.kind)}
          <div class="hint">${esc(a.phone)} · ${esc(a.address || '')}<br>${a.listing_count} listings · ${a.claim_count} claims · ID ${esc(a.id)}</div>
            <button class="btn ghost sm" data-reset-password="${esc(a.id)}" data-name="${esc(a.name)}">Reset password</button>
          <button class="btn danger sm" data-delete="${esc(a.id)}" data-name="${esc(a.name)}">Delete account</button></div>`).join('') || '<p class="muted">No accounts.</p>'}
      </div>
      <p style="text-align:right"><button class="btn ghost sm" id="cx">Close</button></p>`);
    $('#cx', b).onclick = closeDlg;
    $('#analyticsPeriod', b).onchange = () => openAdminPanel($('#analyticsPeriod', b).value);
    $('#analyticsCsv', b).onclick = () => downloadAnalyticsCsv(analytics);
    $$('[data-report-download]', b).forEach(btn => btn.onclick = () => {
      const report = reports.find(r => r.report_date === btn.dataset.reportDownload);
      if (report) downloadDailyReportCsv(report);
    });
    $$('[data-report-pdf]', b).forEach(btn => btn.onclick = async () => {
      btn.disabled = true;
      try { await downloadDailyReportPdf(btn.dataset.reportPdf); }
      catch (error) { toast(error.message, true); }
      finally { btn.disabled = false; }
    });
    $$('[data-resolve-flag]', b).forEach(btn => btn.onclick = async () => {
      try {
        await api(`/admin/flags/${encodeURIComponent(btn.dataset.resolveFlag)}/resolve`, { method: 'POST' });
        toast('Report marked reviewed.');
        await openAdminPanel(period);
      } catch (error) { toast(error.message, true); }
    });
    $$('[data-delete]', b).forEach(btn => btn.onclick = async () => {
      if (!confirm(`Delete ${btn.dataset.name} and their listings and claims?`)) return;
      try {
        await api('/admin/accounts/' + encodeURIComponent(btn.dataset.delete), { method: 'DELETE' });
        toast('Account deleted'); await openAdminPanel(period);
      } catch (err) { toast(err.message, true); }
    });
    $$('[data-reset-password]', b).forEach(btn => btn.onclick = async () => {
      if (!confirm(`Confirm ${btn.dataset.name}'s identity before issuing a temporary password. Continue?`)) return;
      try {
        const result = await api(`/admin/accounts/${encodeURIComponent(btn.dataset.resetPassword)}/password-reset`, { method: 'POST' });
        const reset = openDlg(`<h2>Temporary password issued</h2>
          <p>Share this once with the verified account owner using a secure channel. It will not be shown again.</p>
          <p><code class="code">${esc(result.temporary_password)}</code></p>
          <p class="hint">The owner must sign in and change this password before using the account.</p>
          <p style="text-align:right;margin-bottom:0"><button class="btn" id="cx">Done</button></p>`);
        $('#cx', reset).onclick = () => openAdminPanel(period);
      } catch (err) { toast(err.message, true); }
    });
  } catch (err) {
    if (err.message.includes('Admin login')) { S.admin = null; store.del('bc_admin'); openAdminLogin(); }
    else toast(err.message, true);
  }
}

/* ------------------------------------------------------------ tabs */
function syncTabs() { $$('#tabs button').forEach(b => b.classList.toggle('on', b.dataset.tab === S.tab)); }
$('#tabs').addEventListener('click', e => { const b = e.target.closest('button[data-tab]'); if (!b) return; S.tab = b.dataset.tab; syncTabs(); render(); });
$('#locBtn').onclick = () => openLoc();
$('#meBtn').onclick = () => (S.me ? openProfile() : openLogin());

let renderSeq = 0;
async function render(silent = false) {
  const seq = ++renderSeq, v = $('#view');
  if (!silent) v.innerHTML = '<p class="empty">Loading…</p>';
  try {
    const html = await ({
      find: viewFind, share: viewShare, activity: viewActivity, network: viewNetwork,
      ride: viewRide, guide: viewGuide, impact: viewImpact,
    }[S.tab])(v);
    if (seq !== renderSeq) return; // a newer render started
    if (silent && v.contains(document.activeElement) && /^(INPUT|SELECT|TEXTAREA)$/.test(document.activeElement.tagName)) { afterHook = null; return; } // never disturb typing
    if (typeof html === 'string') v.innerHTML = html;
    localizeRoot(v);
    v.querySelectorAll('[data-after]').forEach(() => {});
    afterRender();
  } catch (err) { if (seq === renderSeq && !silent) v.innerHTML = `<p class="empty">⚠️ ${esc(err.message)}</p>`; }
}
let afterHook = null;
function handleFoodImages(root = document) {
  $$('img[data-food-image]', root).forEach(image => { image.onerror = () => image.remove(); });
}
function afterRender() {
  if (afterHook) { const h = afterHook; afterHook = null; h(); }
  handleFoodImages();
  tick();
}

function foodImageHTML(imageId, title) {
  return imageId
    ? `<img class="food-image" data-food-image src="${API}/media/${encodeURIComponent(imageId)}" alt="${esc(title)}" loading="lazy">`
    : '';
}
function validateFoodImage(file) {
  const extensions = new Set(['.jpg', '.jpeg', '.png', '.webp']);
  const allowedTypes = new Set(['image/jpeg', 'image/png', 'image/webp']);
  const extension = file.name.slice(file.name.lastIndexOf('.')).toLowerCase();
  if (!extensions.has(extension) || (file.type && !allowedTypes.has(file.type))) {
    throw new Error('Choose a JPG, JPEG, PNG or WebP image.');
  }
  if (file.size > 5 * 1024 * 1024) throw new Error('Food images must be 5 MB or smaller.');
}
async function uploadFoodImage(file) {
  validateFoodImage(file);
  let response;
  try {
    response = await fetch(`${API}/orgs/${encodeURIComponent(S.me.id)}/food-images`, {
      method: 'POST',
      headers: {
        'X-Org-Token': S.me.token,
        'Content-Type': file.type || 'application/octet-stream',
      },
      body: file,
    });
  } catch {
    throw new Error('Could not upload the image. Check your connection and try again.');
  }
  if (!response.ok) {
    let message = `Image upload failed (${response.status}).`;
    try { message = (await response.json()).detail || message; } catch { /* retain explicit status */ }
    throw new Error(message);
  }
  return (await response.json()).image_id;
}

/* ------------------------------------------------------------ FIND FOOD */
function priceHTML(l) {
  if (l.is_free) return `<span class="price free">FREE</span>`;
  return `<span class="price">₹${num(l.price_per_unit)}/${esc(l.unit)}${l.market_price_per_unit ? `<s>₹${num(l.market_price_per_unit)}</s>` : ''}</span>${l.discount_pct ? ` <span class="badge">${l.discount_pct}% off</span>` : ''}`;
}
function listingCard(l, { mine = false, routeSelection = false } = {}) {
  const k = KIND[l.donor_kind];
  let dist = l.distance_km != null ? `📍 ${l.distance_km.toFixed(1)} km` : '';
  if (l.distance_km != null) { const bk = rideFares(Math.max(0.5, l.distance_km * ROAD_FACTOR))[0]; dist += ` · 🏍️ ride ~₹${bk.lo}–${bk.hi}`; }
  return `<article class="card" data-id="${esc(l.id)}">
    ${foodImageHTML(l.image_id, l.title)}
    <div class="row" style="align-items:flex-start"><div class="row" style="justify-content:flex-start;align-items:flex-start;gap:10px"><span class="emoji">${l.emoji}</span>
      <div><h3 class="ttl">${esc(l.title)}</h3><div class="muted small">${k.icon} ${esc(l.donor_name)}${dist ? ' · ' + dist : ''}</div></div></div>${priceHTML(l)}</div>
    <div class="badges"><span class="badge ${l.group === 'COOKED' ? 'cooked' : ''}">${l.group === 'COOKED' ? '🍲 Cooked' : '🥬 Raw'}</span>
      <span class="badge ${l.is_veg ? 'veg' : 'nonveg'}">${l.is_veg ? '● Veg' : '● Non-veg'}</span>
      <span class="badge">${num(l.quantity_left)} ${esc(l.unit)} left</span>
      ${l.donor_rating_count ? `<button type="button" class="badge rating-badge" data-show-ratings="${esc(l.org_id)}" data-org-name="${esc(l.donor_name)}">⭐ ${l.donor_rating.toFixed(1)} ${esc(t('coordination'))} · ${l.donor_rating_count}</button>` : '<span class="badge">New donor</span>'}
      ${l.match_score != null ? `<span class="badge match-badge">${esc(t('matchScore'))} · ${l.match_score}/100</span>` : ''}</div>
    ${l.donor_rating_count ? `<p class="hint rating-details">${esc(t('foodAverage'))} ${l.food_condition_rating?.toFixed(1) ?? '—'}/5 · ${esc(t('accuracyAverage'))} ${l.listing_accuracy_rating?.toFixed(1) ?? '—'}/5</p>` : ''}
      ${l.estimated_load_kg != null ? `<p class="hint">${esc(t('estimatedLoad'))}: ~${l.estimated_load_kg} kg; portions can be smaller than the full listing.</p>` : ''}
    ${l.match_reasons?.length ? `<p class="hint match-reasons">${l.match_reasons.map(esc).join(' · ')}</p>` : ''}
    ${l.description ? `<div class="small">${esc(l.description)}</div>` : ''}
    ${freshHTML(l)}
    ${safetyScreenHTML(l)}
    <div class="row wrap"><span class="hint">${esc(l.address || '')}</span>
      ${routeSelection ? `<label class="pill route-select"><input type="checkbox" data-route-select="${esc(l.id)}" ${S.routeSelection.includes(l.id) ? 'checked' : ''} ${!S.routeSelection.includes(l.id) && S.routeSelection.length >= 8 ? 'disabled' : ''}> Add pickup</label>` : ''}
      ${mine ? '' : `<div class="row wrap">      <button class="btn ghost sm" data-report-listing="${esc(l.id)}">${esc(t('reportIssue'))}</button>
        <button class="btn" data-reserve="${esc(l.id)}" ${minsLeft(l.expires_at) <= 0 || S.offlineListings ? 'disabled' : ''}>${S.offlineListings ? 'Offline · view only' : l.is_free ? 'Reserve free' : 'Reserve'}</button></div>`}</div>
  </article>`;
}
function routeMapHTML(result) {
  const coordinates = result.geometry?.coordinates;
  if (!Array.isArray(coordinates) || coordinates.length < 2) {
    return '<div class="route-map-empty">Road geometry is unavailable. Use the ordered pickup list below.</div>';
  }
  const points = coordinates.filter(point => Array.isArray(point) && point.length >= 2
    && Number.isFinite(point[0]) && Number.isFinite(point[1]));
  if (points.length < 2) return '<div class="route-map-empty">Road geometry is unavailable. Use the ordered pickup list below.</div>';
  const bounds = { minLng: Infinity, maxLng: -Infinity, minLat: Infinity, maxLat: -Infinity };
  for (const point of points) {
    bounds.minLng = Math.min(bounds.minLng, point[0]);
    bounds.maxLng = Math.max(bounds.maxLng, point[0]);
    bounds.minLat = Math.min(bounds.minLat, point[1]);
    bounds.maxLat = Math.max(bounds.maxLat, point[1]);
  }
  const { minLng, maxLng, minLat, maxLat } = bounds;
  const width = 720, height = 280, padding = 28;
  const x = lng => padding + (lng - minLng) / Math.max(0.00001, maxLng - minLng) * (width - padding * 2);
  const y = lat => height - padding - (lat - minLat) / Math.max(0.00001, maxLat - minLat) * (height - padding * 2);
  const stride = Math.max(1, Math.ceil(points.length / 500));
  const path = points.filter((_, index) => index % stride === 0 || index === points.length - 1)
    .map(point => `${x(point[0]).toFixed(1)},${y(point[1]).toFixed(1)}`).join(' ');
  const markers = [
    { ...result.destination, order: 'D' },
    ...result.stops.map(stop => ({ ...stop, order: stop.order })),
    { ...result.destination, order: 'D' },
  ].map(stop => `<g><circle cx="${x(stop.lng).toFixed(1)}" cy="${y(stop.lat).toFixed(1)}" r="13" class="route-marker"></circle>
    <text x="${x(stop.lng).toFixed(1)}" y="${(y(stop.lat) + 4).toFixed(1)}" text-anchor="middle" class="route-marker-label">${esc(stop.order)}</text></g>`).join('');
  const waypoints = result.stops.map(stop => `${stop.lat},${stop.lng}`).join('%7C');
  const destination = `${result.destination.lat},${result.destination.lng}`;
  const maps = `https://www.google.com/maps/dir/?api=1&origin=${encodeURIComponent(destination)}&destination=${encodeURIComponent(destination)}${waypoints ? `&waypoints=${waypoints}` : ''}&travelmode=driving`;
  return `<div class="route-map-wrap"><svg class="route-map" viewBox="0 0 ${width} ${height}" role="img" aria-label="Optimized route map showing pickup sequence">
    <polyline points="${path}" class="route-line"></polyline>${markers}</svg></div>
    <p class="hint">Schematic route from road geometry; markers show the optimized visiting order.</p>
    <a class="btn ghost sm" href="${maps}" target="_blank" rel="noopener noreferrer">Open turn-by-turn directions in Google Maps</a>`;
}
function openOptimizedRoute(result) {
  const b = openDlg(`<h2>Optimized food pickup route</h2>
    <p class="muted small">Start and final drop-off: ${esc(result.destination.name)} · ${esc(result.destination.address || '')}</p>
    <p class="preview" id="routePlanSummary"></p>
    ${routeMapHTML(result)}
    <h3>Visiting order</h3>
    <ol class="route-stops">${result.stops.map(stop => `<li>${foodImageHTML(stop.image_id, stop.title)}<b>${esc(stop.title)}</b> · ${esc(stop.donor_name)}<br><span class="hint">${esc(stop.address || '')}</span></li>`).join('')}
      <li><b>Final drop-off:</b> ${esc(result.destination.name)} · ${esc(result.destination.address || '')}</li></ol>
    <p class="row" style="justify-content:flex-end"><button class="btn ghost" id="closeRoutePlan">Close</button></p>`);
  $('#closeRoutePlan', b).onclick = closeDlg;
  handleFoodImages(b);
  const distance = `${(result.distance_meters / 1000).toFixed(1)} km road distance`;
  const duration = Number.isFinite(result.duration_seconds)
    ? ` · about ${Math.round(result.duration_seconds / 60)} min`
    : '';
  $('#routePlanSummary', b).textContent = result.geometry_available
    ? `Optimized visiting order · ${distance}${duration}.`
    : `${distance}${duration}. ${result.geometry_message || 'Road route details are unavailable.'}`;
}
async function openRatings(orgId, orgName) {
  try {
    const ratings = await api(`/orgs/${encodeURIComponent(orgId)}/ratings`);
    const b = openDlg(`<h2>⭐ Pickup ratings</h2><p class="muted small">${esc(orgName)} · Reviewer identities are not shown.</p>
      <div class="rating-reviews">${ratings.length ? ratings.map(rating => `<article class="card">
        <div class="row wrap"><b>Coordination ${rating.coordination}/5</b><span class="hint">${esc(new Date(rating.created_at).toLocaleDateString())}</span></div>
        <div class="hint">Food condition ${rating.food_condition ?? '—'}/5 · Listing accuracy ${rating.listing_accuracy ?? '—'}/5</div>
        ${rating.comment ? `<p class="small">${esc(rating.comment)}</p>` : ''}
        <button class="btn ghost sm" data-report-rating="${esc(rating.id)}">Report review</button>
      </article>`).join('') : '<p class="empty">No pickup ratings yet.</p>'}</div>
      <p class="hint">Ratings are opinions about completed pickups, not evidence that food is safe.</p>
      <p style="text-align:right;margin-bottom:0"><button class="btn ghost" id="closeRatings">Close</button></p>`);
    $('#closeRatings', b).onclick = closeDlg;
    $$('[data-report-rating]', b).forEach(button => button.onclick = () => {
      const ratingId = button.dataset.reportRating;
      openReportForm('RATING', ratingId, `Review for ${orgName}`);
    });
  } catch (error) {
    toast(error.message, true);
  }
}
function openReportForm(subjectType, subjectId, subjectTitle) {
  if (!S.me) return openLogin();
  const isRating = subjectType === 'RATING';
  const b = openDlg(`<h2>${isRating ? 'Report a review' : 'Report a listing issue'}</h2>
    <p class="muted small">${esc(subjectTitle)}</p>
    <form id="reportForm">
      <div class="f"><label for="reportReason">What is the concern?</label><select id="reportReason" required>
        ${isRating ? '<option value="ABUSIVE">Abusive or inappropriate review</option><option value="OTHER">Other concern</option>' : '<option value="SAFETY_CONCERN">Food handling or safety concern</option><option value="INACCURATE">Listing information is inaccurate</option><option value="OTHER">Other concern</option>'}
      </select></div>
      <div class="f"><label for="reportDetails">Details (optional)</label><textarea id="reportDetails" maxlength="500" rows="3" placeholder="Describe the issue so the team can review it."></textarea></div>
      <p class="hint">A report is sent to the administrator for review. It does not automatically label food unsafe.</p>
      <div class="row"><button type="button" class="btn ghost" id="cancelReport">Cancel</button><button class="btn danger" id="submitReport">Send report</button></div>
    </form>`);
  $('#cancelReport', b).onclick = closeDlg;
  $('#reportForm', b).onsubmit = async event => {
    event.preventDefault();
    const submit = $('#submitReport', b);
    submit.disabled = true;
    try {
      await api(`/orgs/${encodeURIComponent(S.me.id)}/reports`, {
        method: 'POST',
        body: JSON.stringify({
          subject_type: subjectType,
          subject_id: subjectId,
          reason: $('#reportReason', b).value,
          details: $('#reportDetails', b).value.trim(),
        }),
      });
      closeDlg();
      toast('Report sent to the administrator for review.');
    } catch (error) {
      toast(error.message, true);
      submit.disabled = false;
    }
  };
}
async function requestOptimizedRoute() {
  if (!S.me || S.me.kind !== 'NGO') return toast('Sign in with an NGO profile to plan pickups.', true);
  if (!S.routeSelection.length) return toast('Select at least one food pickup.', true);
  try {
    const result = await api(`/orgs/${encodeURIComponent(S.me.id)}/route-plan`, {
      method: 'POST',
      body: JSON.stringify({ listing_ids: S.routeSelection }),
    });
    openOptimizedRoute(result);
  } catch (error) {
    toast(error.message, true);
  }
}
async function openEditListing(listing) {
  if (!S.catalog) S.catalog = await api('/catalog');
  const items = S.catalog.items;
  const itemOptions = group => items.filter(item => item.group === group)
    .map(item => `<option value="${esc(item.key)}" ${item.key === listing.item_key ? 'selected' : ''}>${item.emoji} ${esc(item.label)}</option>`).join('');
  const prepared = new Date(Date.parse(listing.prepared_at) - new Date(listing.prepared_at).getTimezoneOffset() * 60000)
    .toISOString().slice(0, 16);
  const item = items.find(value => value.key === listing.item_key);
  const maxHours = listing.storage === 'COLD' ? item.cold_h : item.room_h;
  const currentHours = listing.total_shelf_minutes / 60;
  const override = currentHours < maxHours - 0.02 ? currentHours.toFixed(2) : '';
  const b = openDlg(`<h2>Edit food listing</h2>
    <form id="editListing">
      ${foodImageHTML(listing.image_id, listing.title)}
      <div class="f"><label for="editImage">Replace food image (JPG, PNG or WebP; max 5 MB)</label><input id="editImage" type="file" accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp"></div>
      ${listing.image_id ? '<label class="pill"><input id="removeImage" type="checkbox" style="width:auto"> Remove current image</label>' : ''}
      <div class="f"><label for="editItem">Food type</label><select id="editItem" required><optgroup label="Cooked food">${itemOptions('COOKED')}</optgroup><optgroup label="Raw food">${itemOptions('RAW')}</optgroup></select></div>
      <div class="f"><label for="editTitle">Title</label><input id="editTitle" maxlength="80" value="${esc(listing.title)}" required></div>
      <div class="f"><label for="editDescription">Details</label><textarea id="editDescription" maxlength="300" rows="2">${esc(listing.description)}</textarea></div>
      <div class="cols"><div class="f"><label for="editQuantity">Total quantity (${esc(listing.unit)})</label><input id="editQuantity" type="number" min="0.1" max="100000" step="any" value="${listing.quantity}" required></div>
        <div class="f"><label for="editUnit">Unit</label><select id="editUnit">${S.catalog.units.map(unit => `<option ${unit === listing.unit ? 'selected' : ''}>${unit}</option>`).join('')}</select></div></div>
      <div class="f"><label><input id="editFree" type="checkbox" ${listing.is_free ? 'checked' : ''} style="width:auto"> Give it away for free</label></div>
      <div class="cols" id="editPaid" ${listing.is_free ? 'hidden' : ''}><div class="f"><label for="editPrice">Price per unit (₹)</label><input id="editPrice" type="number" min="0" max="100000" step="any" value="${listing.price_per_unit}"></div>
        <div class="f"><label for="editMarket">Market price (₹, optional)</label><input id="editMarket" type="number" min="0" max="100000" step="any" value="${listing.market_price_per_unit ?? ''}"></div></div>
      <div class="cols"><div class="f"><label for="editStorage">Storage</label><select id="editStorage"><option value="ROOM" ${listing.storage === 'ROOM' ? 'selected' : ''}>Room temperature / hot-held</option><option value="COLD" ${listing.storage === 'COLD' ? 'selected' : ''}>Refrigerated / cold</option></select></div>
        <div class="f"><label for="editPrepared">Cooked / bought at</label><input id="editPrepared" type="datetime-local" value="${prepared}" required></div></div>
      <fieldset class="safety-fields"><legend>${esc(t('checklist'))}</legend>
        <label><input id="editPackaging" type="checkbox" ${listing.safety_screening?.packaging_intact ? 'checked' : ''} required> Packaging is intact</label>
        <label><input id="editHandling" type="checkbox" ${listing.safety_screening?.clean_handling ? 'checked' : ''} required> Handled and packed hygienically</label>
        <label><input id="editVisual" type="checkbox" ${listing.safety_screening?.no_visible_spoilage ? 'checked' : ''} required> No visible spoilage or contamination</label>
        <div class="f"><label for="editTemperature">Temperature reading in °C (optional; reported only)</label><input id="editTemperature" type="number" min="-50" max="100" step="0.1" value="${listing.safety_screening?.temperature_c ?? ''}"></div>
        <p class="hint">${esc(t('checklistNote'))}</p>
      </fieldset>
      <div class="cols"><div class="f"><label for="editOverride">Safe-hours limit (optional; may only shorten)</label><input id="editOverride" type="number" min="0.25" step="0.25" value="${override}"></div>
        <div class="f"><label><input id="editVeg" type="checkbox" ${listing.is_veg ? 'checked' : ''} style="width:auto"> Vegetarian</label></div></div>
      <p class="hint">Already reserved or picked-up quantity cannot be removed.</p>
      <div class="row"><button type="button" class="btn ghost" id="editCancel">Cancel</button><button class="btn" id="editSave">Save changes</button></div>
    </form>`);
  const form = $('#editListing', b);
  handleFoodImages(b);
  $('#editCancel', b).onclick = closeDlg;
  $('#editFree', b).onchange = () => { $('#editPaid', b).hidden = $('#editFree', b).checked; };
  let stagedImageId = null;
  $('#editImage', b).onchange = () => {
    const file = $('#editImage', b).files[0];
    if (!file) return;
    try { validateFoodImage(file); }
    catch (error) { $('#editImage', b).value = ''; toast(error.message, true); }
  };
  form.onsubmit = async event => {
    event.preventDefault();
    const save = $('#editSave', b);
    save.disabled = true;
    try {
      const imageFile = $('#editImage', b).files[0];
      if (imageFile) stagedImageId = await uploadFoodImage(imageFile);
      const currentItem = items.find(value => value.key === $('#editItem', b).value);
      const body = {
        item_key: $('#editItem', b).value,
        title: $('#editTitle', b).value,
        description: $('#editDescription', b).value,
        quantity: +$('#editQuantity', b).value,
        unit: $('#editUnit', b).value,
        price_per_unit: $('#editFree', b).checked ? 0 : +$('#editPrice', b).value || 0,
        market_price_per_unit: $('#editFree', b).checked || !$('#editMarket', b).value ? null : +$('#editMarket', b).value,
        storage: $('#editStorage', b).value,
        prepared_at: new Date($('#editPrepared', b).value).toISOString(),
        safe_hours_override: $('#editOverride', b).value ? +$('#editOverride', b).value : null,
        is_veg: $('#editVeg', b).checked,
        packaging_intact: $('#editPackaging', b).checked,
        clean_handling: $('#editHandling', b).checked,
        no_visible_spoilage: $('#editVisual', b).checked,
        temperature_c: $('#editTemperature', b).value === '' ? null : +$('#editTemperature', b).value,
        image_id: $('#removeImage', b)?.checked ? null : (stagedImageId || listing.image_id || null),
      };
      if (!currentItem) throw new Error('Choose a valid food type.');
      await api(`/orgs/${encodeURIComponent(S.me.id)}/listings/${encodeURIComponent(listing.id)}`, {
        method: 'PUT',
        body: JSON.stringify(body),
      });
      closeDlg();
      toast('Listing updated.');
      render();
    } catch (error) {
      toast(error.message, true);
      save.disabled = false;
    }
  };
}
async function viewFind() {
  const f = S.f, p = new URLSearchParams();
  const receiver = S.me && ['NGO', 'INDIVIDUAL'].includes(S.me.kind);
  const sortMode = receiver && f.sort === 'auto' ? 'match' : f.sort;
  if (S.loc) { p.set('lat', S.loc.lat); p.set('lng', S.loc.lng); p.set('radius_km', f.radius); }
  if (f.group) p.set('group', f.group);
  if (f.veg) p.set('veg_only', '1');
  if (f.free) p.set('free_only', '1');
  p.set('sort', S.loc ? (sortMode === 'soonest' ? 'soonest' : 'auto') : 'soonest');
  let list;
  try {
    list = await api('/listings?' + p);
    S.offlineListings = false;
    store.set('bc_find_cache', {
      label: S.loc?.label || '',
      items: list,
      saved_at: Date.now(),
    });
  } catch (error) {
    const cached = store.get('bc_find_cache', null);
    if (!cached || cached.label !== (S.loc?.label || '')
      || (navigator.onLine && !error.message.includes('Cannot reach the server'))) throw error;
    list = cached.items.filter(item => (!f.group || item.group === f.group)
      && (item.distance_km == null || item.distance_km <= f.radius)
      && (!f.veg || item.is_veg) && (!f.free || item.is_free));
    S.offlineListings = true;
    S.offlineCacheAge = Date.now() - cached.saved_at;
  }
  if (receiver && sortMode === 'match' && !S.offlineListings) {
    const matchParams = new URLSearchParams({ radius_km: String(f.radius) });
    if (S.loc) {
      matchParams.set('lat', String(S.loc.lat));
      matchParams.set('lng', String(S.loc.lng));
    }
    if (+S.matchPrefs.quantity > 0) {
      matchParams.set('quantity', String(+S.matchPrefs.quantity));
      matchParams.set('unit', S.matchPrefs.unit);
    }
    if (+S.matchPrefs.capacityKg > 0) {
      matchParams.set('max_load_kg', String(+S.matchPrefs.capacityKg));
    }
    const matches = await api(`/orgs/${encodeURIComponent(S.me.id)}/recommendations?${matchParams}`);
    const matching = new Map(matches.map(item => [item.id, item]));
    list = list.map(item => matching.has(item.id) ? { ...item, ...matching.get(item.id) } : item)
      .sort((a, b) => (b.match_score ?? -1) - (a.match_score ?? -1)
        || a.minutes_left - b.minutes_left);
  }
  const canPlanRoute = S.me?.kind === 'NGO';
  afterHook = () => {
    const v = $('#view');
    $$('[data-f]', v).forEach(el => el.onchange = () => {
      const k = el.dataset.f; f[k] = el.type === 'checkbox' ? el.checked : (k === 'radius' ? +el.value : el.value); render();
    });
    const sl = $('#setLoc', v); if (sl) sl.onclick = () => openLoc();
    $$('[data-reserve]', v).forEach(b => b.onclick = () => openReserve(list.find(x => x.id === b.dataset.reserve)));
    const matchForm = $('#matchPreferences', v);
    if (matchForm) matchForm.onsubmit = event => {
      event.preventDefault();
      S.matchPrefs = {
        quantity: $('#matchQuantity', matchForm).value,
        unit: $('#matchUnit', matchForm).value,
        capacityKg: $('#matchCapacity', matchForm).value,
      };
      store.set('bc_match_prefs', S.matchPrefs);
      render();
    };
    $$('[data-report-listing]', v).forEach(button => button.onclick = () => {
      const listing = list.find(item => item.id === button.dataset.reportListing);
      if (listing) openReportForm('LISTING', listing.id, listing.title);
    });
    $$('[data-show-ratings]', v).forEach(button => button.onclick = () => {
      openRatings(button.dataset.showRatings, button.dataset.orgName);
    });
    $$('[data-route-select]', v).forEach(input => input.onchange = () => {
      const id = input.dataset.routeSelect;
      if (input.checked && !S.routeSelection.includes(id)) {
        if (S.routeSelection.length >= 8) return toast('A route can include up to eight pickups.', true);
        S.routeSelection.push(id);
      } else {
        S.routeSelection = S.routeSelection.filter(selected => selected !== id);
      }
      render();
    });
    const plan = $('#planRoute', v);
    if (plan) plan.onclick = requestOptimizedRoute;
    const clearRoute = $('#clearRouteSelection', v);
    if (clearRoute) clearRoute.onclick = () => { S.routeSelection = []; render(); };
    const ds = $('#signupNow', v); if (ds) ds.onclick = openSignup;
  };
  const opt = (val, cur, txt) => `<option value="${val}" ${String(val) === String(cur) ? 'selected' : ''}>${txt}</option>`;
  return `  ${S.offlineListings ? `<div class="banner offline-banner">📴 Offline view · showing saved listings from ${new Date(Date.now() - S.offlineCacheAge).toLocaleString()}. Reservations and changes need a connection.</div>` : ''}
  ${receiver && sortMode === 'match' && !S.offlineListings ? `<div class="banner info">${esc(t('matchDisclosure'))}</div>` : ''}
    ${S.loc ? '' : `<div class="banner">📍 <b>Set your location</b> to see food near you, sorted by distance. <button class="btn sm" id="setLoc" style="margin-left:6px">Set location</button></div>`}
    ${S.me ? '' : `<div class="banner info">🙋 Reserving food needs a free profile (NGO or person in need). Have surplus to give? Sign up as a market vendor, wedding venue or restaurant. <button class="btn sm" id="signupNow" style="margin-left:6px">Sign up</button></div>`}
    <div class="filters">
      ${S.loc ? `<select data-f="radius" aria-label="Distance">${[2, 5, 10, 25, 50].map(r => opt(r, f.radius, `Within ${r} km`)).join('')}</select>` : ''}
      <select data-f="group" aria-label="Food type">${opt('', f.group, 'All food')}${opt('COOKED', f.group, '🍲 Cooked')}${opt('RAW', f.group, '🥬 Raw / groceries')}</select>
      ${S.loc ? `<select data-f="sort" aria-label="Sort">${receiver ? opt('auto', sortMode, 'Best match') : ''}${opt('nearest', sortMode, 'Nearest first')}${opt('soonest', sortMode, 'Expiring soonest')}</select>` : ''}
      <label class="pill"><input type="checkbox" data-f="veg" ${f.veg ? 'checked' : ''} style="width:auto"> Veg only</label>
      <label class="pill"><input type="checkbox" data-f="free" ${f.free ? 'checked' : ''} style="width:auto"> Free only</label>
    </div>
    ${receiver && sortMode === 'match' ? `<form id="matchPreferences" class="match-preferences card">
      <h3>${esc(t('match'))}: tailor recommendations</h3>
      <div class="match-preference-fields">
        <div class="f"><label for="matchQuantity">${esc(t('requestedAmount'))}</label><input id="matchQuantity" type="number" min="0.1" max="100000" step="any" value="${esc(S.matchPrefs.quantity)}"></div>
        <div class="f"><label for="matchUnit">${esc(t('matchUnit'))}</label><select id="matchUnit">${['kg', 'litres', 'plates', 'pieces'].map(unit => `<option ${unit === S.matchPrefs.unit ? 'selected' : ''}>${esc(unit)}</option>`).join('')}</select></div>
        <div class="f"><label for="matchCapacity">${esc(t('pickupCapacity'))}</label><input id="matchCapacity" type="number" min="0.1" max="500" step="any" value="${esc(S.matchPrefs.capacityKg)}"></div>
        <button class="btn sm" type="submit">${esc(t('applyMatch'))}</button>
      </div>
      <p class="hint">${esc(t('matchDisclosure'))}</p>
    </form>` : ''}
    ${canPlanRoute ? `<div class="route-toolbar card"><div><b>Plan multiple pickups</b><div class="hint">Select up to eight locations; the route returns to your saved NGO address.</div></div><div class="row wrap"><span class="badge">${S.routeSelection.length}/8 selected</span><button class="btn ghost sm" id="clearRouteSelection" ${S.routeSelection.length ? '' : 'disabled'}>Clear</button><button class="btn sm" id="planRoute" ${S.routeSelection.length && !S.offlineListings ? '' : 'disabled'}>Optimize route</button></div></div>` : ''}
    <h2>${list.length ? `${list.length} listing${list.length > 1 ? 's' : ''}${S.loc ? ' near ' + esc(S.loc.label) : ''}` : 'Nothing here right now'}</h2>
    ${list.length ? `<div class="grid">${list.map(l => listingCard(l, { mine: S.me && l.org_id === S.me.id, routeSelection: canPlanRoute })).join('')}</div>`
      : `<div class="empty">No surplus food listed${S.loc ? ` within ${f.radius} km` : ''} with these filters.<br>Try a wider distance, or check back soon – listings appear as markets and wedding venues finish service.</div>`}`;
}

function openReserve(l) {
  if (!S.me) return openSignup();
  const max = l.quantity_left;
  const b = openDlg(`<h2>${l.emoji} ${esc(l.title)}</h2>
    ${foodImageHTML(l.image_id, l.title)}
    <p class="muted small" style="margin-top:-6px">${esc(l.donor_name)} · ${esc(l.address || '')}</p>
    ${freshHTML(l)}
    ${safetyScreenHTML(l)}
    <form id="rf" style="margin-top:14px"><div class="f"><label for="qty">How much do you need? (${esc(l.unit)}, max ${num(max)})</label>
      <input id="qty" type="number" min="0.1" max="${max}" step="any" value="${Math.min(max, 1)}" required></div>
      <p class="preview" id="tot"></p><div id="ride"></div>
    <p class="hint">⚠️ Collect before the handling-guidance window ends (<b>${esc(clock(l.expires_at))}</b>). A photo or checklist cannot prove food is safe. If storage history is unclear or anything seems wrong, do not serve it.</p>
      <div class="row"><button type="button" class="btn ghost" id="cx">Cancel</button><button class="btn" id="go">Reserve</button></div></form>`);
  handleFoodImages(b);
  const upd = () => { const q = +$('#qty', b).value || 0; $('#tot', b).innerHTML = l.is_free ? `<b>Free</b> – ${num(q)} ${esc(l.unit)}` : `Total to pay on pickup: <b>₹${num(q * l.price_per_unit)}</b>`; };
  const rideUpd = () => { $('#ride', b).innerHTML = rideBlock(l.lat, l.lng, toKg(+$('#qty', b).value || 0, l.unit)); };
  $('#qty', b).oninput = () => { upd(); rideUpd(); }; upd(); rideUpd();
  $('#cx', b).onclick = closeDlg;
  $('#rf', b).onsubmit = async e => {
    e.preventDefault(); $('#go', b).disabled = true;
    try {
      const c = await api(`/listings/${l.id}/claims?org_id=${encodeURIComponent(S.me.id)}`, { method: 'POST', body: JSON.stringify({ quantity: +$('#qty', b).value }) });
      showClaim(c, true); render();
    } catch (err) { toast(err.message, true); $('#go', b).disabled = false; }
  };
}
function showClaim(c, fresh = false) {
  const b = openDlg(`<h2>${fresh ? '✅ Reserved!' : 'Reservation'}</h2>
    <p><b>${c.emoji} ${num(c.quantity)} ${esc(c.unit)}</b> of ${esc(c.title)}<br><span class="muted small">${c.total_price ? 'Pay ₹' + num(c.total_price) + ' on pickup' : 'Free'}</span></p>
    ${foodImageHTML(c.image_id, c.title)}
    <p class="small" style="margin-bottom:4px">Show this pickup code to ${esc(c.donor_name)}:</p><p style="margin-top:0"><span class="code">${esc(c.code)}</span></p>
    <p class="small">📍 ${esc(c.pickup_address || 'Ask the donor for the address')}<br>📞 <a href="${phoneLink(c.donor_phone)}">${esc(c.donor_phone)}</a><br>⏳ Collect within <b>${fmtDur(c.minutes_left)}</b> (handling guidance window ends ${esc(clock(c.expires_at))})</p>
    ${rideBlock(c.lat, c.lng, toKg(c.quantity, c.unit))}
    <p style="text-align:right;margin:0"><button class="btn" id="ok">Done</button></p>`);
  handleFoodImages(b);
  $('#ok', b).onclick = closeDlg;
}

/* ------------------------------------------------------------ SHARE FOOD */
async function viewShare() {
  if (!S.catalog) S.catalog = await api('/catalog');
  if (!S.me) { afterHook = () => { $('#su2').onclick = openSignup; }; return `<div class="empty">Sign up as a market vendor, wedding venue or restaurant to share surplus food.<br><br><button class="btn" id="su2">Create donor profile</button></div>`; }
  if (!isDonor()) { afterHook = () => { $('#sw').onclick = () => { S.me = null; store.del('bc_me'); updateHeader(); openSignup(); }; }; return `<div class="empty">Your profile (<b>${KIND[S.me.kind].label}</b>) is for receiving food.<br>Only markets, wedding venues and restaurants can post surplus.<br><br><button class="btn ghost" id="sw">Switch to a donor profile</button></div>`; }

  const items = S.catalog.items, group = g => items.filter(i => i.group === g).map(i => `<option value="${i.key}">${i.emoji} ${esc(i.label)}</option>`).join('');
  afterHook = () => {
    const v = $('#view'), F = $('#sf', v);
    const cur = () => items.find(i => i.key === F.item.value);
    const calc = () => {
      const it = cur(), hrs = F.storage.value === 'COLD' ? it.cold_h : it.room_h, ago = Math.max(0, +F.ago.value || 0);
      const own = F.override.value ? Math.min(hrs, +F.override.value) : hrs, left = (own - ago) * 60;
      const bx = $('#prev', v);
      if (left < 15) { bx.className = 'banner'; bx.innerHTML = `⛔ Only ${fmtDur(Math.max(0, left))} would remain in the handling guidance window, too little to share. ${it.note ? esc(it.note) : ''}`; F.go.disabled = true; }
      else {
        const until = new Date(Date.now() + left * 60000).toISOString();
        bx.className = 'preview';
        bx.innerHTML = `⏳ Handling guidance window: about <b>${fmtDur(left)}</b> – until <b>${esc(clock(until))}</b> (${F.storage.value === 'COLD' ? 'cold storage' : 'room temp / hot-held'}).${it.note ? `<br><span class="hint">${esc(it.note)}</span>` : ''}`;
        F.go.disabled = false;
      }
    };
    const onItem = () => { const it = cur(); F.unit.value = it.default_unit; F.veg.checked = it.veg; calc(); };
    F.item.onchange = onItem;
    ['storage', 'ago', 'override'].forEach(n => F[n].oninput = calc);
    F.free.onchange = () => { $('#paid', v).hidden = F.free.checked; };
    let stagedImageId = null, stagedFileKey = '';
    F.image.onchange = () => {
      stagedImageId = null;
      stagedFileKey = '';
      const file = F.image.files[0];
      if (!file) return;
      try { validateFoodImage(file); }
      catch (error) { F.image.value = ''; toast(error.message, true); }
    };
    onItem();
    F.onsubmit = async e => {
      e.preventDefault(); F.go.disabled = true;
      const free = F.free.checked, body = {
        item_key: F.item.value, title: F.ttl.value || null, description: F.desc.value, quantity: +F.qty.value, unit: F.unit.value,
        price_per_unit: free ? 0 : +F.price.value || 0, market_price_per_unit: free || !F.market.value ? null : +F.market.value,
        storage: F.storage.value, prepared_at: new Date(Date.now() - (+F.ago.value || 0) * 3600000).toISOString(),
        safe_hours_override: F.override.value ? +F.override.value : null, is_veg: F.veg.checked,
        packaging_intact: F.packaging.checked,
        clean_handling: F.handling.checked,
        no_visible_spoilage: F.visual.checked,
        temperature_c: F.temperature.value === '' ? null : +F.temperature.value,
      };
      try {
        const imageFile = F.image.files[0];
        const fileKey = imageFile ? `${imageFile.name}:${imageFile.size}:${imageFile.lastModified}` : '';
        if (imageFile && (!stagedImageId || stagedFileKey !== fileKey)) {
          stagedImageId = await uploadFoodImage(imageFile);
          stagedFileKey = fileKey;
        }
        body.image_id = stagedImageId;
        await api(`/orgs/${S.me.id}/listings`, { method: 'POST', body: JSON.stringify(body) });
        toast('Listed! Nearby NGOs and people can now reserve it.');
        S.tab = 'activity'; syncTabs(); render();
      }
      catch (err) { toast(err.message, true); F.go.disabled = false; }
    };
  };
  return `<h2>Share surplus food</h2><p class="muted" style="margin-top:-6px">Posting as <b>${esc(S.me.name)}</b>. Pickup is from your registered location.</p>
    <form id="sf" class="card" autocomplete="off">
      <div class="f"><label for="item">What food is it?</label><select id="item" name="item"><optgroup label="🍲 Cooked food">${group('COOKED')}</optgroup><optgroup label="🥬 Raw food &amp; groceries">${group('RAW')}</optgroup></select></div>
      <div class="f"><label for="ttl">Title (optional)</label><input id="ttl" name="ttl" maxlength="80" placeholder="e.g. Veg biryani from tonight's reception"></div>
      <div class="f"><label for="desc">Details (optional)</label><textarea id="desc" name="desc" rows="2" maxlength="300" placeholder="What's in it, how it's packed…"></textarea></div>
      <div class="f"><label for="image">Food photo (optional; JPG, JPEG, PNG or WebP, max 5 MB)</label><input id="image" name="image" type="file" accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp"><span class="hint">A clear photo helps nearby recipients identify the donation.</span></div>
      <div class="cols"><div class="f"><label for="qty">Quantity</label><input id="qty" name="qty" type="number" min="0.1" step="any" required value="10"></div>
        <div class="f"><label for="unit">Unit</label><select id="unit" name="unit">${S.catalog.units.map(u => `<option>${u}</option>`).join('')}</select></div></div>
      <div class="f"><label><input type="checkbox" name="free" checked style="width:auto"> Give it away for free</label></div>
      <div class="cols" id="paid" hidden><div class="f"><label for="price">Your price per unit (₹)</label><input id="price" name="price" type="number" min="0" step="any" value="0"></div>
        <div class="f"><label for="market">Normal market price (₹, optional)</label><input id="market" name="market" type="number" min="0" step="any"></div></div>
      <div class="cols"><div class="f"><label for="storage">How is it stored?</label><select id="storage" name="storage"><option value="ROOM">Room temp / kept hot</option><option value="COLD">Refrigerated / cold room</option></select></div>
        <div class="f"><label for="ago">Cooked / bought how many hours ago?</label><input id="ago" name="ago" type="number" min="0" step="0.25" value="0"></div></div>
      <fieldset class="safety-fields"><legend>${esc(t('checklist'))}</legend>
        <label><input type="checkbox" name="packaging" required> Packaging is intact</label>
        <label><input type="checkbox" name="handling" required> Handled and packed hygienically</label>
        <label><input type="checkbox" name="visual" required> No visible spoilage or contamination</label>
        <div class="f"><label for="temperature">Temperature reading in °C (optional; reported only)</label><input id="temperature" name="temperature" type="number" min="-50" max="100" step="0.1"></div>
        <p class="hint">${esc(t('checklistNote'))} Germs may not be visible.</p>
      </fieldset>
      <div class="cols"><div class="f"><label for="override">Your own safe-hours limit (optional)</label><input id="override" name="override" type="number" min="0.25" step="0.25" placeholder="only to shorten"></div>
        <div class="f"><label><input type="checkbox" name="veg" style="width:auto"> Vegetarian</label><span class="hint">Auto-set from the food type. Change if needed.</span></div></div>
      <div id="prev" class="preview"></div>
      <button class="btn" name="go" style="width:100%">Publish to nearby NGOs &amp; people</button>
    </form>`;
}

/* ------------------------------------------------------------ MY ACTIVITY */
function claimCard(c, role) {
  const done = ['PICKED_UP', 'COMPLETED', 'CANCELLED'].includes(c.status);
  const stat = {
    RESERVED: '🟡 Reserved',
    CONFIRMED: '🔵 Confirmed',
    PICKED_UP: '📦 Picked up',
    COMPLETED: '✅ Completed',
    CANCELLED: '❌ Cancelled',
  }[c.status];
  const who = role === 'donor'
    ? `For <b>${esc(c.receiver_name)}</b> (${KIND[c.receiver_kind].label}) · <a href="${phoneLink(c.receiver_phone)}">${esc(c.receiver_phone)}</a>`
    : `From <b>${esc(c.donor_name)}</b> · <a href="${phoneLink(c.donor_phone)}">${esc(c.donor_phone)}</a><br>📍 ${esc(c.pickup_address)}`;
  return `<article class="card">${foodImageHTML(c.image_id, c.title)}<div class="row wrap"><b>${c.emoji} ${num(c.quantity)} ${esc(c.unit)} · ${esc(c.title)}</b><span class="badge">${stat}</span></div>
    <p class="small" style="margin:6px 0">${who}</p>
    <div class="row wrap"><span>Pickup code <span class="code" style="font-size:1.1rem;padding:4px 8px">${esc(c.code)}</span>
    </span>
      <span class="hint">${c.total_price ? '₹' + num(c.total_price) : 'Free'}${!done ? ` · ${c.minutes_left > 0 ? fmtDur(c.minutes_left) + ' left in guidance window' : 'guidance window passed'}` : ''}</span></div>
    <div class="row wrap" style="justify-content:flex-end;margin-top:8px">
      ${role === 'donor' && c.status === 'RESERVED' ? `<button class="btn sm" data-confirm="${esc(c.id)}">Confirm reservation</button>` : ''}
      ${role === 'donor' && c.status === 'CONFIRMED' ? `<button class="btn sm" data-pick="${esc(c.id)}">Mark picked up</button>` : ''}
      ${role === 'receiver' && c.status === 'PICKED_UP' ? `<button class="btn sm" data-complete="${esc(c.id)}">Mark completed</button>` : ''}
      ${['RESERVED', 'CONFIRMED'].includes(c.status) ? `<button class="btn danger sm" data-cancel="${esc(c.id)}">Cancel</button>` : ''}
      ${c.status === 'COMPLETED' && !c.reviewed_by_me ? `<button class="btn ghost sm" data-rate="${esc(c.id)}" data-rate-role="${role}">${esc(t('ratePickup'))}</button>` : ''}
      ${c.status === 'COMPLETED' && c.reviewed_by_me ? '<span class="badge rating-badge">✓ Rated</span>' : ''}
    </div></article>`;
}
function openRateClaim(claim, role) {
  const isReceiver = role === 'receiver';
  const scoreOptions = `<option value="5">5 · Excellent</option><option value="4">4 · Good</option><option value="3">3 · Okay</option><option value="2">2 · Poor</option><option value="1">1 · Very poor</option>`;
  const b = openDlg(`<h2>Rate this pickup</h2>
    <p class="muted small">${esc(claim.title)} · ${esc(claim.donor_name)}</p>
    <form id="ratingForm">
      ${isReceiver ? `<div class="f"><label for="foodCondition">${esc(t('foodCondition'))}</label><select id="foodCondition" required>${scoreOptions}</select></div>
        <div class="f"><label for="listingAccuracy">${esc(t('listingAccuracy'))}</label><select id="listingAccuracy" required>${scoreOptions}</select></div>` : ''}
      <div class="f"><label for="coordination">${esc(t('coordination'))}</label><select id="coordination" required>${scoreOptions}</select></div>
      <div class="f"><label for="ratingComment">Optional comment</label><textarea id="ratingComment" maxlength="500" rows="3" placeholder="Keep feedback respectful and specific."></textarea></div>
      <p class="hint">Only participants in this completed pickup can rate it. Ratings are not proof of food safety.</p>
      <div class="row"><button type="button" class="btn ghost" id="cancelRating">Cancel</button><button class="btn" id="submitRating">Submit rating</button></div>
    </form>`);
  $('#cancelRating', b).onclick = closeDlg;
  $('#ratingForm', b).onsubmit = async event => {
    event.preventDefault();
    const body = {
      coordination: +$('#coordination', b).value,
      comment: $('#ratingComment', b).value.trim(),
    };
    if (isReceiver) {
      body.food_condition = +$('#foodCondition', b).value;
      body.listing_accuracy = +$('#listingAccuracy', b).value;
    }
    const submit = $('#submitRating', b);
    submit.disabled = true;
    try {
      await api(`/orgs/${encodeURIComponent(S.me.id)}/claims/${encodeURIComponent(claim.id)}/ratings`, {
        method: 'POST', body: JSON.stringify(body),
      });
      closeDlg();
      toast(t('feedback'));
      render();
    } catch (error) {
      toast(error.message, true);
      submit.disabled = false;
    }
  };
}
async function viewActivity() {
  if (!S.me) { afterHook = () => { $('#su2').onclick = openSignup; }; return `<div class="empty">Sign up or log in to see your reservations and listings.<br><br><button class="btn" id="su2">Sign up</button></div>`; }
  const don = isDonor();
  const [mine, listings, incoming] = await Promise.all([
    api(`/orgs/${S.me.id}/claims`), don ? api(`/orgs/${S.me.id}/listings`) : [], don ? api(`/orgs/${S.me.id}/incoming-claims`) : []]);
  afterHook = () => {
    const v = $('#view');
    $$('[data-confirm]', v).forEach(b => b.onclick = async () => {
      try { await api(`/orgs/${encodeURIComponent(S.me.id)}/claims/${encodeURIComponent(b.dataset.confirm)}/confirm`, { method: 'POST' }); toast('Reservation confirmed.'); render(); }
      catch (error) { toast(error.message, true); }
    });
    $$('[data-pick]', v).forEach(b => b.onclick = async () => { try { await api(`/orgs/${S.me.id}/claims/${b.dataset.pick}/pickup`, { method: 'POST' }); toast('Marked as picked up'); render(); } catch (e) { toast(e.message, true); } });
    $$('[data-complete]', v).forEach(b => b.onclick = async () => {
      try { await api(`/orgs/${encodeURIComponent(S.me.id)}/claims/${encodeURIComponent(b.dataset.complete)}/complete`, { method: 'POST' }); toast('Reservation marked completed.'); render(); }
      catch (error) { toast(error.message, true); }
    });
    $$('[data-rate]', v).forEach(button => button.onclick = () => {
      const claims = button.dataset.rateRole === 'donor' ? incoming : mine;
      const claim = claims.find(item => item.id === button.dataset.rate);
      if (claim) openRateClaim(claim, button.dataset.rateRole);
    });
    $$('[data-cancel]', v).forEach(b => b.onclick = async () => { if (!confirm('Cancel this reservation? The food goes back on the list.')) return; try { await api(`/orgs/${S.me.id}/claims/${b.dataset.cancel}/cancel`, { method: 'POST' }); toast('Reservation cancelled'); render(); } catch (e) { toast(e.message, true); } });
    $$('[data-close]', v).forEach(b => b.onclick = async () => { if (!confirm('Take this listing down?')) return; try { await api(`/orgs/${S.me.id}/listings/${b.dataset.close}/close`, { method: 'POST' }); toast('Listing removed'); render(); } catch (e) { toast(e.message, true); } });
    $$('[data-edit-listing]', v).forEach(b => b.onclick = () => openEditListing(listings.find(l => l.id === b.dataset.editListing)));
    $$('[data-delete-listing]', v).forEach(b => b.onclick = async () => {
      if (!confirm('Permanently delete this listing? Listings with reservation history must be taken down instead.')) return;
      try {
        await api(`/orgs/${encodeURIComponent(S.me.id)}/listings/${encodeURIComponent(b.dataset.deleteListing)}`, { method: 'DELETE' });
        toast('Listing deleted.');
        render();
      } catch (error) { toast(error.message, true); }
    });
  };
  const sec = (t, body, empty) => `<h2>${t}</h2>${body || `<p class="muted">${empty}</p>`}`;
  return `${don ? sec(`Reservations on my food (${incoming.length})`, incoming.map(c => claimCard(c, 'donor')).join(''), 'Nobody has reserved your food yet.')
    + sec(`My listings (${listings.length})`, listings.length ? `<div class="grid">${listings.map(l => `<div>${listingCard(l, { mine: true })}${l.status === 'ACTIVE' ? `<p class="row wrap" style="justify-content:flex-end;margin:6px 0 14px"><button class="btn ghost sm" data-edit-listing="${esc(l.id)}">Edit</button><button class="btn danger sm" data-delete-listing="${esc(l.id)}">Delete</button><button class="btn danger sm" data-close="${esc(l.id)}">Take down</button></p>` : '<p class="hint">Closed</p>'}</div>`).join('')}</div>` : '', 'You have not shared anything yet. Use the Share food tab.') : ''}
    ${sec(`My reservations (${mine.length})`, mine.map(c => claimCard(c, 'receiver')).join(''), 'You have not reserved any food yet. Find some in the Find food tab.')}`;
}
/* ------------------------------------------------------------ NEARBY NETWORK */
async function viewNetwork() {
  if (!S.loc) { afterHook = () => { $('#sl').onclick = () => openLoc(); }; return `<div class="empty">Set your location to see NGOs, markets, wedding venues and restaurants around you.<br><br><button class="btn" id="sl">Set location</button></div>`; }
  const n = S.net, p = new URLSearchParams({ lat: S.loc.lat, lng: S.loc.lng, radius_km: n.radius });
  if (n.kind) p.set('kind', n.kind);
  const orgs = await api('/orgs/nearby?' + p);
  afterHook = () => { $$('[data-n]', $('#view')).forEach(el => el.onchange = () => { n[el.dataset.n] = el.dataset.n === 'radius' ? +el.value : el.value; render(); }); };
  const opt = (v, cur, t) => `<option value="${v}" ${String(v) === String(cur) ? 'selected' : ''}>${t}</option>`;
  return `<h2>Nearby network</h2><p class="muted" style="margin-top:-6px">Organisations registered near <b>${esc(S.loc.label)}</b>. Call them directly to coordinate.</p>
    <div class="filters"><select data-n="kind" aria-label="Type">${opt('', n.kind, 'Everyone')}${['NGO', 'MARKET_VENDOR', 'WEDDING_VENUE', 'RESTAURANT'].map(k => opt(k, n.kind, `${KIND[k].icon} ${KIND[k].label}`)).join('')}</select>
      <select data-n="radius" aria-label="Distance">${[5, 15, 30, 60].map(r => opt(r, n.radius, `Within ${r} km`)).join('')}</select></div>
    ${orgs.length ? `<div class="grid">${orgs.map(o => `<article class="card"><div class="row"><b>${KIND[o.kind].icon} ${esc(o.name)}</b><span class="badge">${o.distance_km.toFixed(1)} km</span></div>
      <div class="muted small">${KIND[o.kind].label}${o.address ? ' · ' + esc(o.address) : ''}</div>
      <div class="hint">${o.rating_count ? `⭐ ${o.rating_average.toFixed(1)} average pickup coordination · ${o.rating_count} rating${o.rating_count === 1 ? '' : 's'}` : 'No pickup ratings yet'}</div>
      <div class="row"><a class="btn ghost sm" href="${phoneLink(o.phone)}">📞 ${esc(o.phone)}</a></div></article>`).join('')}</div>`
      : '<div class="empty">No registered organisations in this area yet. Be the first to sign up and invite your local market or NGO.</div>'}`;
}

/* ------------------------------------------------------------ RIDE COST */
async function viewRide() {
  const r = S.ride, names = S.areas.map(a => a.name);
  if (!r.from) { r.from = (S.loc && names.includes(S.loc.label) ? S.loc.label : names[0]) || ''; }
  if (!r.to) r.to = names.find(n => n !== r.from) || r.from;
  const opt = (cur, n) => `<option ${n === cur ? 'selected' : ''}>${esc(n)}</option>`;
  afterHook = () => {
    const v = $('#view'), draw = () => {
      const a = areaByName($('#rf', v).value), b = areaByName($('#rt', v).value), kg = Math.max(0.1, +$('#rkg', v).value || 0.1);
      r.from = a.name; r.to = b.name; r.kg = kg;
      $('#rout', v).innerHTML = rideHTML(roadKm(a.lat, a.lng, b.lat, b.lng), kg);
    };
    ['rf', 'rt', 'rkg'].forEach(id => { $('#' + id, v).oninput = draw; }); draw();
  };
  if (!names.length) return '<div class="empty">Could not load the Belagavi area list. Check your connection and reopen this tab.</div>';
  return `<h2>Ride cost</h2><p class="muted" style="margin-top:-6px">Estimate what a Rapido or Uber ride costs to move food between two parts of Belagavi.</p>
    <div class="card"><div class="cols"><div class="f"><label for="rf">Pickup from</label><select id="rf">${names.map(n => opt(r.from, n)).join('')}</select></div>
      <div class="f"><label for="rt">Deliver to</label><select id="rt">${names.map(n => opt(r.to, n)).join('')}</select></div></div>
      <div class="f"><label for="rkg">Load (kg). 1 plate is about 0.4 kg</label><input id="rkg" type="number" min="0.1" step="any" value="${r.kg}"></div></div>
    <div id="rout"></div>`;
}

/* ------------------------------------------------------------ SHELF-LIFE GUIDE */
async function viewGuide() {
  if (!S.catalog) S.catalog = await api('/catalog');
  const row = i => `<tr><td>${i.emoji} ${esc(i.label)}${i.veg ? '' : ' <span class="badge nonveg">Non-veg</span>'}</td><td>${fmtDur(i.room_h * 60)}</td><td>${fmtDur(i.cold_h * 60)}</td><td class="small muted">${esc(i.note)}</td></tr>`;
  const tbl = (g, t) => `<h2>${t}</h2><div class="card tablewrap"><table><thead><tr><th>Food</th><th>Room temp / hot</th><th>Fridge / cold</th><th>Note</th></tr></thead><tbody>${S.catalog.items.filter(i => i.group === g).map(row).join('')}</tbody></table></div>`;
  return `<div class="banner info"><b>Handling-time guidance</b> BhojanChain counts from when the food was cooked (or bought) and applies conservative time limits. Listings show a live guidance-window countdown; this cannot confirm that food is safe. Donors can shorten the limit but never extend it, and listings are hidden when the window expires.</div>
    ${tbl('COOKED', '🍲 Cooked food')}${tbl('RAW', '🥬 Raw food &amp; groceries')}
    <p class="hint">These are guidelines, not guarantees. Time, storage, temperature and transport all matter. Harmful germs may not change smell or appearance. Do not rely on a photo, checklist, smell or taste to prove food is safe; follow local food-safety guidance, and discard food when its handling history is uncertain.</p>`;
}

async function viewImpact() {
  const impact = await api('/impact');
  const units = impact.rescued_quantity_by_unit.length
    ? impact.rescued_quantity_by_unit.map(item => `<span class="impact-unit"><b>${num(item.quantity)}</b> ${esc(item.unit)}</span>`).join('')
    : `<span class="muted">${esc(t('impactEmpty'))}</span>`;
  return `<section class="impact-hero">
      <span class="impact-kicker">${esc(t('impactKicker'))}</span>
      <h2>${esc(t('impactTitle'))}</h2>
      <p>${esc(t('impactIntro'))}</p>
    </section>
    <div class="impact-metrics">
      <article class="impact-metric"><span class="impact-icon">✅</span><b>${impact.completed_pickups.toLocaleString()}</b><span>${esc(t('impactCompleted'))}</span></article>
      <article class="impact-metric"><span class="impact-icon">🍽️</span><b>${num(impact.plate_servings)}</b><span>${esc(t('impactPlates'))}</span></article>
      <article class="impact-metric"><span class="impact-icon">🧺</span><b>${impact.active_donors.toLocaleString()}</b><span>${esc(t('impactDonors'))}</span></article>
      <article class="impact-metric"><span class="impact-icon">🤝</span><b>${impact.active_receivers.toLocaleString()}</b><span>${esc(t('impactReceivers'))}</span></article>
    </div>
    <section class="card impact-quantities"><h3>${esc(t('impactRescued'))}</h3><div class="impact-units">${units}</div>
      <p class="hint">${esc(t('plateNote'))} ${esc(t('impactUnitNote'))}</p>
    </section>
    <div class="banner info"><b>${esc(t('impactTransparencyTitle'))}</b><br>${esc(t('impactTransparencyBody'))}</div>`;
}

/* ------------------------------------------------------------ boot */
loadAreas().then(() => {
  updateHeader(); syncTabs(); render();
  if (S.me) refreshNotifications().catch(error => toast(error.message, true));
  if (S.me?.must_change_password) openChangePassword();
});

/* ------------------------------------------------------------ live updates */
/* Every 15 seconds (and when the app comes back to the screen) re-read the lists so food listed or reserved on any other phone appears without a refresh. */
const LIVE_TABS = ['find', 'activity', 'network', 'impact'];
function liveRefresh() {
  if (S.me) refreshNotifications().catch(error => {
    if (S.notificationError !== error.message) toast(error.message, true);
    S.notificationError = error.message;
  });
  if (document.hidden) return;
  if (!dlg.open && LIVE_TABS.includes(S.tab)) render(true);
}
setInterval(liveRefresh, 15000);
document.addEventListener('visibilitychange', liveRefresh);
window.addEventListener('online', liveRefresh);
