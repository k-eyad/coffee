// Every UI string lives here, so an English dictionary can be added later without touching views.
// Keys are grouped by screen. Placeholders use {name}.
export default {
  'app.name': 'Coffee',

  'nav.label': 'التنقل الرئيسي',
  'nav.today': 'اليوم',
  'nav.week': 'الأسبوع',
  'nav.english': 'الإنجليزية',
  'nav.notes': 'الملاحظات',
  'nav.more': 'المزيد',

  'common.back': 'رجوع',
  'common.soon': 'قريباً في المرحلة {phase}',
  'common.loadError': 'تعذّر فتح هذه الصفحة.',
  'common.retry': 'أعد المحاولة',

  'today.emptyTitle': 'هنا ستظهر أولوياتك الثلاث ومهام اليوم',
  'week.emptyTitle': 'هنا ستخطّط لأسبوعك من السبت إلى الجمعة',
  'english.emptyTitle': 'هنا روتين الإنجليزية اليومي ومراجعة المفردات',
  'notes.emptyTitle': 'هنا ملاحظاتك وملخصات المحاضرات',

  'more.university': 'الجامعة',
  'more.ideas': 'الأفكار المؤجلة',
  'more.review': 'مراجعة الجمعة',
  'more.stats': 'الإحصائيات',
  'more.tracks': 'المسارات',
  'more.settings': 'الإعدادات والنسخ الاحتياطي',
  'more.aboutLine': 'حول التطبيق: Coffee · الإصدار {version}',

  'placeholder.university': 'المواد والامتحانات والدرجات ودفتر الأخطاء',
  'placeholder.ideas': 'أفكارك الجديدة تنتظر هنا حتى المراجعة الفصلية',
  'placeholder.review': 'معالج مراجعة الجمعة في 15 دقيقة',
  'placeholder.stats': 'أين ذهب وقتك هذا الأسبوع مقارنةً بالميزانية',
  'placeholder.tracks': 'مسار تعلّم ذاتي نشط واحد فقط في كل مرة',

  'settings.title': 'الإعدادات',
  'settings.appearance': 'المظهر',
  'settings.theme': 'الثيم',
  'settings.theme.dark': 'داكن',
  'settings.theme.light': 'فاتح',
  'settings.theme.system': 'تلقائي',
  'settings.app': 'التطبيق',
  'settings.versionLine': 'الإصدار {version}',

  'install.hint': 'ثبّت Coffee على شاشتك الرئيسية ليفتح بسرعة ويعمل دون إنترنت.',
  'install.button': 'ثبّت التطبيق',
  'install.installed': 'التطبيق مثبّت على هذا الجهاز.',
  'install.viaMenu': 'لتثبيته: من قائمة Chrome (⋮) اختر «تثبيت التطبيق» أو «إضافة إلى الشاشة الرئيسية».',

  'update.available': 'يتوفر تحديث — اضغط للتحديث',

  // Used from Phase 1. Iraqi month names; weekday index follows Date#getDay (0 = Sunday).
  'date.weekdays': ['الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'],
  'date.months': [
    'كانون الثاني', 'شباط', 'آذار', 'نيسان', 'أيار', 'حزيران',
    'تموز', 'آب', 'أيلول', 'تشرين الأول', 'تشرين الثاني', 'كانون الأول',
  ],
};
