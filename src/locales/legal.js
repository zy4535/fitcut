// Privacy Policy + Terms of Use text, per language.
// {email} = CONTACT_EMAIL and {date} = LAST_UPDATED from components/Legal.jsx.
// Each section is [heading, paragraph].
//
// NOTE: plain-language starting point, NOT legal advice (see Legal.jsx). The
// Chinese text is a translation for convenience; the English text governs.

const en = {
  updated: "Last updated {date}",
  note: "",
  privacy: {
    title: "Privacy Policy",
    sections: [
      ["What FitCut collects",
        "To do its job, FitCut stores the information you give it: your email address and password (for your account), your profile (age, sex, height, weight, activity level, goal, time zone, and your language, unit, budget and water-goal preferences), and the entries you log — weigh-ins, foods, saved meals, water, cardio sessions, workout routines, and strength sets (exercise, weight, reps, and the lift coach's per-rep measurements; never video). If you turn on reminders, it also stores the times you chose and the notification address your browser gives for each device, and sends the reminder through your browser maker's notification service (Apple, Google, Mozilla or Microsoft). That's it. There are no ads, no trackers, and no analytics scripts."],
      ["Where it lives",
        "Your data is stored in a Supabase database (hosted on cloud infrastructure in the United States) and is only readable by your own account — every record is locked to your user ID at the database level. The app itself is served by Vercel. Your login session is kept on your device so you stay signed in."],
      ["Meal photos",
        "If you use the photo estimate feature, your photo is sent to Google's Gemini API to produce a calorie estimate, then discarded. FitCut never stores your photos — not in the database, not on the server, not anywhere. Google processes the image under its own terms, and on Google's free API tier, submitted content may be used by Google to improve its services. If you're not comfortable with that, simply don't use the photo feature; everything else works without it."],
      ["Food search",
        "When you search for a food or scan a barcode, your search term or the barcode number is sent to the USDA FoodData Central and Open Food Facts databases to look up nutrition facts. No account information is sent with these lookups."],
      ["What FitCut never does",
        "Your data is never sold, shared with advertisers, or used for anything other than showing you your own tracking. There is no third-party analytics and no marketing email."],
      ["Your data, your call",
        "From the Goal tab you can export everything FitCut has about you as a file, or permanently delete your account and all of its data. Deletion is immediate and cannot be undone."],
      ["Age",
        "FitCut is not intended for children under 13, and calorie restriction is generally not appropriate for minors — if you're under 18, talk to a parent and a doctor before using a calorie tracker."],
      ["Questions",
        "Email {email} about anything privacy-related, including data requests."],
    ],
  },
  terms: {
    title: "Terms of Use",
    sections: [
      ["What FitCut is",
        "FitCut is a personal calorie, macro, and cardio tracker. It estimates calorie targets using standard published formulas (Mifflin–St Jeor for metabolism, ACSM equations for treadmill cardio) and nutrition data from public databases. Estimates are just that — estimates. Nutrition databases contain errors, portion sizes vary, and photo estimates are rough guesses you should adjust."],
      ["Not medical advice",
        "FitCut is not a medical device and does not provide medical, nutrition, or health advice. Calorie targets it shows are generic calculations, not recommendations tailored to your health. Before starting a weight-loss or weight-gain plan — especially an aggressive one — talk to a doctor or registered dietitian. Stop and seek professional help if tracking food starts to feel compulsive or distressing; tools like this aren't appropriate for everyone, and they are not suitable for anyone with a history of disordered eating."],
      ["Your account",
        "You're responsible for keeping your login credentials safe and for what happens under your account. Use FitCut only for lawful, personal purposes, and don't attempt to access other users' data or disrupt the service."],
      ["No warranty",
        "FitCut is provided \"as is,\" free of charge, without warranties of any kind. To the maximum extent permitted by law, its operator is not liable for any damages arising from your use of the app, including decisions you make based on its numbers."],
      ["Changes and termination",
        "The app may change or shut down at any time. These terms may be updated; the date above reflects the latest revision. Continuing to use FitCut after a change means you accept the updated terms."],
      ["Contact",
        "Questions about these terms: {email}."],
    ],
  },
};

const zh = {
  updated: "最后更新：{date}",
  note: "本中文版本是为方便阅读而提供的译文；如与英文版本有出入，以英文版本为准。",
  privacy: {
    title: "隐私政策",
    sections: [
      ["FitCut 收集哪些信息",
        "为了实现其功能，FitCut 会保存你提供的信息：你的邮箱和密码（用于你的账号）、你的个人资料（年龄、性别、身高、体重、活动量、目标、时区，以及你的语言、单位、预算和饮水目标偏好），还有你记录的内容——称重、饮食、保存的套餐、饮水、有氧运动、训练计划和力量训练组（动作、重量、次数，以及动作教练对每次动作的测量数据；绝不包含视频）。如果你开启提醒，还会保存你选择的时间，以及浏览器为每台设备提供的通知地址，并通过浏览器厂商（Apple、Google、Mozilla 或 Microsoft）的通知服务发送提醒。仅此而已。没有广告，没有追踪器，也没有统计分析脚本。"],
      ["数据存放在哪里",
        "你的数据保存在 Supabase 数据库中（托管于美国的云基础设施），只有你自己的账号可以读取——每条记录都在数据库层面与你的用户 ID 绑定。应用本身由 Vercel 提供服务。你的登录状态保存在你的设备上，以便你保持登录。"],
      ["餐食照片",
        "如果你使用拍照估算功能，照片会被发送到 Google 的 Gemini API 以生成热量估算，随后即被丢弃。FitCut 从不保存你的照片——不存入数据库，不存在服务器上，也不存在任何其他地方。Google 会依据其自身条款处理图片；在 Google 的免费 API 层级下，提交的内容可能会被 Google 用于改进其服务。如果你对此有顾虑，不使用拍照功能即可；其他功能均不受影响。"],
      ["食物搜索",
        "当你搜索食物或扫描条形码时，你的搜索词或条形码号码会被发送到 USDA FoodData Central 和 Open Food Facts 数据库，以查询营养信息。这些查询不会附带任何账号信息。"],
      ["FitCut 绝不会做的事",
        "你的数据绝不会被出售、提供给广告商，或用于向你展示你自己的记录之外的任何用途。没有第三方统计分析，也没有营销邮件。"],
      ["你的数据，由你决定",
        "在“目标”页中，你可以把 FitCut 保存的关于你的全部数据导出为文件，也可以永久删除你的账号及其全部数据。删除立即生效，且无法撤销。"],
      ["年龄",
        "FitCut 不面向 13 岁以下的儿童，而且限制热量摄入通常不适合未成年人——如果你未满 18 岁，请在使用热量记录工具之前先与家长和医生沟通。"],
      ["疑问",
        "任何与隐私相关的事宜（包括数据请求），请发邮件至 {email}。"],
    ],
  },
  terms: {
    title: "使用条款",
    sections: [
      ["FitCut 是什么",
        "FitCut 是一款个人热量、营养素和有氧运动记录工具。它使用公开发表的标准公式（用于代谢的 Mifflin–St Jeor 公式、用于跑步机有氧的 ACSM 公式）以及公共数据库中的营养数据来估算热量目标。估算终究只是估算。营养数据库可能有误，份量因人而异，拍照估算也只是粗略的猜测，需要你自行调整。"],
      ["不构成医疗建议",
        "FitCut 不是医疗器械，不提供医疗、营养或健康建议。它显示的热量目标是通用计算的结果，并非针对你个人健康状况的建议。在开始减重或增重计划之前——尤其是较为激进的计划——请咨询医生或注册营养师。如果记录饮食开始让你感到强迫或痛苦，请停止使用并寻求专业帮助；这类工具并不适合所有人，也不适合有进食障碍史的人。"],
      ["你的账号",
        "你有责任妥善保管登录凭据，并对你账号下发生的行为负责。请仅将 FitCut 用于合法的个人用途，不得试图访问其他用户的数据或干扰服务运行。"],
      ["不提供担保",
        "FitCut 按“现状”免费提供，不附带任何形式的担保。在法律允许的最大范围内，其运营者不对因你使用本应用而产生的任何损失负责，包括你依据其数据所做的决定。"],
      ["变更与终止",
        "本应用可能随时变更或停止运营。本条款可能会更新；上方日期为最近一次修订的日期。在条款变更后继续使用 FitCut，即表示你接受更新后的条款。"],
      ["联系方式",
        "关于本条款的疑问：{email}。"],
    ],
  },
};

export const LEGAL = { en, zh };
