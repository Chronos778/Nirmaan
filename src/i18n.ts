import { useSyncExternalStore } from 'react'

export type Lang = 'en' | 'mr' | 'hi'

const KEY = 'nirmaan-lang'
const listeners = new Set<() => void>()

const readLang = (): Lang => {
  try {
    const v = localStorage.getItem(KEY)
    return v === 'mr' || v === 'hi' || v === 'en' ? v : 'en'
  } catch { return 'en' }
}

let current: Lang = typeof localStorage !== 'undefined' ? readLang() : 'en'
if (typeof document !== 'undefined') document.documentElement.lang = current

export function setLang(next: Lang) {
  current = next
  try { localStorage.setItem(KEY, next) } catch { /* private window */ }
  if (typeof document !== 'undefined') document.documentElement.lang = next
  listeners.forEach((l) => l())
}

export const getLang = () => current

export const LANG_LABELS: Record<Lang, string> = {
  en: 'English',
  mr: 'मराठी',
  hi: 'हिंदी',
}

export const LANG_SHORT: Record<Lang, string> = {
  en: 'EN',
  mr: 'मरा',
  hi: 'हिं',
}

const STRINGS = {
  Today: { en: 'Today', mr: 'आज', hi: 'आज' },
  Workers: { en: 'Workers', mr: 'कामगार', hi: 'मज़दूर' },
  Sites: { en: 'Sites', mr: 'साईट', hi: 'साइट' },
  Stock: { en: 'Stock', mr: 'साठा', hi: 'स्टॉक' },
  Money: { en: 'Money', mr: 'पैसे', hi: 'पैसे' },
  Contacts: { en: 'Contacts', mr: 'संपर्क', hi: 'संपर्क' },
  Calendar: { en: 'Calendar', mr: 'दिनदर्शिका', hi: 'कैलेंडर' },

  Report: { en: 'Report', mr: 'नोंद', hi: 'रिपोर्ट' },
  ReportChange: { en: 'Report a change', mr: 'बदल नोंदवा', hi: 'बदलाव लिखें' },
  Attendance: { en: 'Attendance', mr: 'हजेरी', hi: 'हाज़िरी' },
  Expense: { en: 'Expense', mr: 'खर्च', hi: 'खर्च' },
  LateTruck: { en: 'Late truck', mr: 'गाडी उशिरा', hi: 'गाड़ी देरी' },
  SearchAny: { en: 'Worker, site or material', mr: 'कामगार, साईट किंवा साहित्य', hi: 'मज़दूर, साइट या सामान' },
  FindName: { en: 'Find a name', mr: 'नाव शोधा', hi: 'नाम खोजें' },

  WhosIn: { en: "Who's in today", mr: 'आज कोण आले', hi: 'आज कौन आया' },
  ComingUp: { en: 'Coming up', mr: 'पुढे येणारे', hi: 'आगे आने वाले' },
  SeeAll: { en: 'See all', mr: 'सर्व पहा', hi: 'सभी देखें' },
  AllSorted: { en: 'All sorted', mr: 'सर्व ठीक आहे', hi: 'सब ठीक है' },
  ToFix: { en: 'to fix', mr: 'सुधारणे बाकी', hi: 'ठीक करना बाकी' },
  SitesRunning: { en: 'sites running', mr: 'साईट सुरू', hi: 'साइट चालू' },
  SiteRunning: { en: 'site running', mr: 'साईट सुरू', hi: 'साइट चालू' },
  Free: { en: 'Free', mr: 'मोकळे', hi: 'खाली' },
  Absent: { en: 'Absent', mr: 'गैरहजर', hi: 'गैरहाज़िर' },
  AllIn: { en: 'All in', mr: 'सर्व हजर', hi: 'सभी हाज़िर' },
  Pending: { en: 'Pending', mr: 'बाकी', hi: 'बाकी' },
  Live: { en: 'Live', mr: 'लाईव्ह', hi: 'लाइव' },
  Offline: { en: 'Offline', mr: 'ऑफलाईन', hi: 'ऑफलाइन' },
  Undo: { en: 'Undo', mr: 'मागे घ्या', hi: 'वापस लें' },
  Done: { en: 'Done', mr: 'पूर्ण', hi: 'हो गया' },
  Cancel: { en: 'Cancel', mr: 'रद्द करा', hi: 'रद्द करें' },
  Add: { en: 'Add', mr: 'जोडा', hi: 'जोड़ें' },
  Fix: { en: 'Fix', mr: 'सुधारा', hi: 'ठीक करें' },

  All: { en: 'All', mr: 'सर्व', hi: 'सभी' },
  AllSites: { en: 'All sites', mr: 'सर्व साईट', hi: 'सभी साइट' },
  NeedsFix: { en: 'Needs fix', mr: 'सुधारणा हवी', hi: 'ध्यान चाहिए' },
  ShareSummary: { en: 'Share summary', mr: 'सारांश शेअर करा', hi: 'सारांश शेयर करें' },
  Behind: { en: 'Behind', mr: 'मागे', hi: 'पीछे' },
  OnTrack: { en: 'On track', mr: 'वेळेवर', hi: 'समय पर' },
  Stopped: { en: 'Stopped', mr: 'बंद', hi: 'बंद' },
  UpdateProgress: { en: 'Update progress', mr: 'प्रगती अद्ययावत करा', hi: 'प्रगति अपडेट करें' },
  MarkAttendance: { en: 'Mark attendance', mr: 'हजेरी लावा', hi: 'हाज़िरी लगाएं' },

  Cashflow: { en: 'Cashflow', mr: 'रोकड प्रवाह', hi: 'कैशफ्लो' },
  Wages: { en: 'Wages', mr: 'मजुरी', hi: 'मज़दूरी' },
  LeftAfterToday: { en: 'Left after today', mr: 'आजच्यानंतर शिल्लक', hi: 'आज के बाद बाकी' },
  Lowest: { en: 'Lowest', mr: 'सर्वात कमी', hi: 'सबसे कम' },
  CashAfterEach: { en: 'Cash after each payment', mr: 'प्रत्येक देयकानंतर शिल्लक', hi: 'हर भुगतान के बाद शेष' },
  ClientMoney: { en: 'Client money against spending', mr: 'ग्राहक रक्कम आणि खर्च', hi: 'क्लाइंट पैसा बनाम खर्च' },
  WagesToday: { en: 'Wages to pay today', mr: 'आज द्यायची मजुरी', hi: 'आज देने वाली मज़दूरी' },
  WagesEarned: { en: 'Wages earned this week', mr: 'या आठवड्याची मजुरी', hi: 'इस हफ़्ते की मज़दूरी' },
  ExpensesToday: { en: 'Site expenses today', mr: 'आजचा साईट खर्च', hi: 'आज का साइट खर्च' },
  BillIncome: { en: 'Bill / Income', mr: 'बिल / येणे', hi: 'बिल / आय' },
  Print: { en: 'Print', mr: 'प्रिंट', hi: 'प्रिंट' },
  ShortToday: { en: 'Short today', mr: 'आज कमतरता', hi: 'आज कमी' },

  Cement: { en: 'Cement', mr: 'सिमेंट', hi: 'सीमेंट' },
  Steel: { en: 'Steel', mr: 'लोखंड', hi: 'सरिया' },
  Blocks: { en: 'Blocks', mr: 'विटा / ब्लॉक', hi: 'ब्लॉक' },
  MaterialArrived: { en: '+ Material arrived', mr: '+ साहित्य आले', hi: '+ सामान आया' },
  ChangeDelivery: { en: 'Change delivery date', mr: 'डिलिव्हरी तारीख बदला', hi: 'डिलीवरी तारीख बदलें' },

  Month: { en: 'Month', mr: 'महिना', hi: 'महीना' },
  Projects: { en: 'Projects', mr: 'प्रकल्प', hi: 'प्रोजेक्ट' },
  AddDate: { en: 'Add date', mr: 'तारीख जोडा', hi: 'तारीख जोड़ें' },
  Next7Days: { en: 'Next 7 days', mr: 'पुढील 7 दिवस', hi: 'अगले 7 दिन' },
  WholeMonth: { en: 'Whole month', mr: 'संपूर्ण महिना', hi: 'पूरा महीना' },

  WhatToDo: { en: 'What do you want to do?', mr: 'काय करायचे आहे?', hi: 'क्या करना है?' },
  ChangedToday: { en: 'Changed today', mr: 'आजचे बदल', hi: 'आज के बदलाव' },
  ViewAccess: { en: 'View & access', mr: 'भूमिका आणि भाषा', hi: 'भूमिका और भाषा' },
  Role: { en: 'Role', mr: 'भूमिका', hi: 'भूमिका' },
  Language: { en: 'Language', mr: 'भाषा', hi: 'भाषा' },
  Owner: { en: 'Owner', mr: 'मालक', hi: 'मालिक' },
  Manager: { en: 'Manager', mr: 'व्यवस्थापक', hi: 'मैनेजर' },
  Supervisor: { en: 'Supervisor', mr: 'सुपरवायझर', hi: 'सुपरवाइज़र' },
  StartDayAgain: { en: 'Start the day again', mr: 'दिवस पुन्हा सुरू करा', hi: 'दिन फिर से शुरू करें' },
  WhatThisChanges: { en: 'What this changes', mr: 'यामुळे काय बदलेल', hi: 'इससे क्या बदलेगा' },
  DailySummary: { en: 'Daily summary', mr: 'दैनिक सारांश', hi: 'दैनिक सारांश' },
  ImportExport: { en: 'Import or export data', mr: 'डेटा इम्पोर्ट / एक्सपोर्ट', hi: 'डेटा इम्पोर्ट / एक्सपोर्ट' },
  CopyWhatsApp: { en: 'Copy for WhatsApp', mr: 'WhatsApp साठी कॉपी करा', hi: 'WhatsApp के लिए कॉपी करें' },
  Copied: { en: 'Copied', mr: 'कॉपी झाले', hi: 'कॉपी हो गया' },
  Share: { en: 'Share', mr: 'शेअर करा', hi: 'शेयर करें' },

  FullDay: { en: 'Full day', mr: 'पूर्ण दिवस', hi: 'पूरा दिन' },
  HalfDay: { en: 'Half day', mr: 'अर्धा दिवस', hi: 'आधा दिन' },
  TakePhoto: { en: 'Take photo', mr: 'फोटो काढा', hi: 'फोटो लें' },
  Choose: { en: 'Choose', mr: 'निवडा', hi: 'चुनें' },
  RemovePhoto: { en: 'Remove photo', mr: 'फोटो हटवा', hi: 'फोटो हटाएं' },
} as const

export type TextKey = keyof typeof STRINGS

export function useLang(): Lang {
  return useSyncExternalStore((l) => { listeners.add(l); return () => listeners.delete(l) }, () => current)
}

export function useT() {
  const lang = useLang()
  return (key: TextKey) => STRINGS[key][lang]
}
