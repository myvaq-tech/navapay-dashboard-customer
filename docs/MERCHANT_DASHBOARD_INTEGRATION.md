# ربط لوحة التجار و POS مع NavaPay Backend — وثيقة التكامل

> **الحالة:** تدقيق مبني على قراءة الكود الفعلي (Read-only) — 2026-12-07
> **Frontend:** `navapay-dashboard-customer/src/react-app/` (كل الطلبات عبر `services/api.ts`)
> **Backend:** `navapay-backend/apps/api/src/modules/*` و `navapay-backend/libs/features/src/*` — الـ prefix العام `/api/v1`
> هذه الوثيقة تعكس **الوضع الحالي كما هو** ولا تقترح endpoints غير موجودة إلا تحت عنوان "ناقص" صريح.

## دليل الحالات

| الرمز | المعنى |
|---|---|
| ✅ Wired & Verified | الـ UI يستدعي route موجود، والـ payload والـ response shape متطابقان |
| ⚠️ Mismatch | مربوط لكن يوجد اختلاف محدد (حقل، فلتر، fallback وهمي، خطأ مبتلع…) |
| 🟡 Backend Exists / UI Not Wired | الـ endpoint جاهز ولا تستدعيه أي صفحة |
| ❌ Missing in Backend | لا يوجد endpoint/بيانات في الـ Backend |
| ❌ Missing in UI | لا يوجد تنفيذ في الواجهة |

## حقائق عامة في الـ Backend (تنطبق على كل الأقسام)

1. **لا يوجد global response interceptor** — كل controller يبني الـ response يدوياً بالشكل `{ success, data?, message?, pagination? }` (`apps/api/src/main.ts`؛ `libs/common/src/common.module.ts:14` يسجّل `APP_FILTER` فقط). لذلك قراءة الـ FE لـ `response.data` صحيحة.
2. **`ValidationPipe` عام** (`main.ts:74-83`): `whitelist: true`, `forbidNonWhitelisted: true`, `transform: true`, `enableImplicitConversion: true` → **أي حقل body غير معرّف في الـ DTO يرجع `400 "property X should not exist"`**. الـ query params المقروءة بـ `@Query('x')` (بدون DTO) لا تُتحقق.
3. **Global guards** (`apps/api/src/app.module.ts:110-126`): `JwtAuthGuard`, `RolesGuard`, `KycLevelGuard`. لا يوجد `PinGuard` ولا `ThrottlerGuard` عام.
4. **Routes مكررة** — الفائز حسب ترتيب تسجيل الـ modules (`app.module.ts:101` `MerchantModule` قبل `:107` `FeaturesModule`؛ و `InvoicingModule` قبل `MerchantStatsModule` في `features.module.ts`):
   | Route | المُعرّف في | الفائز فعلياً |
   |---|---|---|
   | `GET /merchant/stats/today` | `merchant.controller.ts:565` + `merchant-stats.controller.ts:28` | `merchant.controller.ts:565` (أرقام number) |
   | `GET /merchant/stats/sales` | `merchant.controller.ts:621` + `merchant-stats.controller.ts:47` | `merchant.controller.ts:621` (`7d/30d/90d` فقط) |
   | `GET /merchant/invoices/stats` | `invoicing.controller.ts:100` + `merchant-stats.controller.ts:69` | `invoicing.controller.ts:100` |
   → `libs/features/src/merchant-stats/merchant-stats.controller.ts` كله **dead code** وله guards وأشكال response مختلفة.
5. **HTTP 200/201 مع `{ success: false }`** بدل status خطأ — موجود في: `merchant/wallet`, `merchant/transactions/:id`, `DELETE merchant/payments/sessions/:id`, `merchant/register`, `PATCH users/me`, `DELETE users/me/sessions/:id`, `GET notifications/:id`, `auth/otp/verify`, `auth/register|login` (device headers), كل `merchant/recurring-invoices*` (لغير المالك)، و `GET /pay/:token`. **يجب على الـ FE فحص `success` وليس فقط `response.ok`.**
6. **Status codes:** أي `@Post` بدون `@HttpCode` يرجع `201` (بما فيها ردود `success:false`)، والباقي `200`.
7. **القيم العشرية (decimal columns) تُرجع كـ string** (مثل `"150.00"`) إلا إذا ذُكر خلاف ذلك.
8. **دور `merchant` في الـ JWT** يُضاف فقط إذا كان `Merchant.status = ACTIVE` لحظة الـ login/refresh (`libs/auth/src/services/auth.service.ts:70-84`, `token.service.ts:181-188`) → تاجر تمت الموافقة عليه بعد الدخول يحتاج `refresh` قبل أي route عليه `@Roles(MERCHANT)`.

---

# القسم 1: خريطة الربط (لكل صفحة)

> العمود "Response path" يشير إلى المسار داخل الـ JSON المُرجع.

## 1.1 الرئيسية — `pages/Dashboard.tsx`

### البيانات المعروضة
| العنصر | الوصف | UI File | Endpoint | Response path | Status |
|---|---|---|---|---|---|
| رصيد المحفظة | الرصيد المتاح | `Dashboard.tsx:99`، `services/wallet.service.ts:70-101` | `GET /merchant/wallet` | `data.balance`, `data.availableBalance`, `data.heldBalance` (strings) | ✅ |
| مبيعات اليوم | مبلغ + نسبة التغيّر | `Dashboard.tsx:212-219`، `services/dashboard.service.ts:50-61` | `GET /merchant/stats/today` | `data.sales`, `data.salesChange` | ✅ |
| عدد العمليات | عدد + نسبة | `Dashboard.tsx:220-227` | `GET /merchant/stats/today` | `data.transactionsCount`, `data.transactionsChange` | ✅ |
| الفواتير المعلقة | العدد | `Dashboard.tsx:118-138` | `GET /merchant/invoices?status=sent|viewed|expired&limit=100` (3 طلبات) | `pagination.total` | ⚠️ يحسب `expired` كمعلقة؛ `GET /merchant/invoices/stats` (`data.pending`) متاح و `dashboardService.getInvoiceStats` (`dashboard.service.ts:82`) غير مستخدم |
| رسم المبيعات | 7 أيام | `Dashboard.tsx:236-278` | `GET /merchant/stats/sales?period=7d` | `data[].date`, `data[].amount` | ✅ |
| آخر العمليات | 5 صفوف | `Dashboard.tsx:303-363`، `dashboard.service.ts:97-109` | `GET /merchant/transactions?page=1&limit=5` | `data.transactions[]` | ✅ |

### الإجراءات
| الإجراء | الوصف | UI File | Endpoint | Request Body | Status |
|---|---|---|---|---|---|
| إجراءات سريعة | تنقل لـ POS/فاتورة/رواتب/عملاء | `Dashboard.tsx:73-78,280-299` | — (navigation) | — | ✅ |

ملاحظة: لا toast عند فشل أي طلب في الصفحة (الـ services ترجع أصفاراً عند الخطأ: `dashboard.service.ts:57-108`).

## 1.2 نظام POS — `pages/POS.tsx`, `POSHistory.tsx`, `POSSuccess.tsx`, `CustomerDisplay.tsx`

### البيانات المعروضة
| العنصر | الوصف | UI File | Endpoint | Response path | Status |
|---|---|---|---|---|---|
| QR الدفع | رمز يمسحه العميل | `POS.tsx:388-402` | `POST /merchant/payments/request` | `data.qrCode` (base64 JSON), `data.requestId`, `data.expiresAt` | ⚠️ **يُعرض كنص base64 خام** (`POS.tsx:394`) وليس صورة QR → غير قابل للمسح |
| حالة الجلسة | انتظار/نجاح/فشل | `POS.tsx:263-304,520-543`، `services/pos.service.ts:156-186` | `GET /merchant/payments/sessions/:id` (كل 2s) | `data.status` (`pending|completed|failed`), `data.transactionId`, `data.amount` | ✅ (الحالة `cancelled→expired` في `pos.service.ts:171` لا تحدث أبداً) |
| شاشة العميل | المبلغ وحالة الدفع | `CustomerDisplay.tsx:15-178` | `GET /merchant/payments/sessions/:id` فقط مع `?session=` | `data.status` | ⚠️ `POS.tsx:38-43` يفتحها بـ `?amount=` فقط → لا polling؛ demo mode ثابت 250000 (`CustomerDisplay.tsx:66-84`) |
| سجل العمليات | قائمة اليوم/الفترة | `POSHistory.tsx:66-110` | `GET /merchant/transactions?page=1&limit=100&startDate&endDate` | `data.transactions[]` | ⚠️ "تاريخ مخصص" بلا inputs؛ بحث client-side على 100 صف؛ أخطاء `console.error` فقط |
| صفحة النجاح | تفاصيل العملية | `POSSuccess.tsx:18-146` | `GET /merchant/transactions/:id` | `data` (Payment خام) | ⚠️ لا `customerName` في هذا الـ route؛ مرجع وهمي `TXN-random` (`POSSuccess.tsx:26`) |

### الإجراءات
| الإجراء | الوصف | UI File | Endpoint | Request Body | Status |
|---|---|---|---|---|---|
| إنشاء طلب دفع | شاشة الدفع الرئيسية | `POS.tsx:246-260`، `pos.service.ts:121-150` | `POST /merchant/payments/request` | `{ amount, currency?, description?, reference?, expiresIn? }` | ⚠️ الـ UI يرسل `amount` number والـ DTO `@IsString` + regex (يمر بسبب `enableImplicitConversion`)؛ `method/customerPhone/branchId/employeeId` تُحذف |
| الدفع بـ NFC | قبول بطاقة NFC | `POS.tsx:347-378` | لا يوجد | — | ❌ Missing in Backend (ولا `NDEFReader` في الـ UI) |
| الدفع بـ QR (العميل يمسح) | — | `POS.tsx:388-402` | `POST /merchant/payments/request` ثم العميل `POST /payments/qr/pay` | — | ⚠️ (انظر عرض الـ QR) |
| مسح QR العميل بالكاميرا | — | `POS.tsx:444-489` | لا يوجد | — | ❌ Missing in UI (وأيضاً لا endpoint "charge customer QR") |
| الدفع برقم الهاتف | إرسال طلب للعميل | `POS.tsx:494-659` | `GET /merchant/customers` + `POST /merchant/payments/request` (الهاتف يُحذف) | — | ❌ Missing in Backend — الـ DTO لا يقبل `customerPhone`؛ الـ UI يعرض "تم إرسال إشعار للعميل" (`POS.tsx:585-588`) ولا يُرسل شيء |
| إلغاء الجلسة | — | `POS.tsx:307-331`، `pos.service.ts:211-216` | `DELETE /merchant/payments/sessions/:id` | — | ✅ |
| الاسترجاع | من صفحة العمليات | `Transactions.tsx:493-506`، `transactions.service.ts:184-201` | `POST /merchant/payments/:id/refund` | `{}` | ✅ (كامل فقط؛ `amount`/`reason` غير مكشوفة) |
| تصدير السجل | — | `POSHistory.tsx:96-110` | `GET /merchant/reports/transactions/export?format=json&from&to` | — | ⚠️ أخطاء `console.error` |
| دخول موظف بـ PIN | — | `pages/LoginPin.tsx:65`، `auth.service.ts:248-280` | `POST /merchant/pos/login` | `{ phone, pinCode }` | ⚠️ يتطلب JWT المالك مسبقاً ولا يرجع tokens؛ الـ UI يستبدل `user` ببيانات الموظف مع إبقاء توكن المالك |
| الورديات (Shifts) | فتح/إغلاق/نقد | `pos.service.ts:325-404` (بلا صفحة) | `merchant/pos/shifts/*` | — | 🟡 |
| الإيصالات | توليد/طباعة/إرسال | — | `merchant/receipts/*` | — | 🟡 |
| أجهزة POS | — | — | `GET/POST/DELETE /merchant/pos/devices` | — | 🟡 |

## 1.3 الفواتير — `pages/Invoices.tsx`, `CreateInvoice.tsx`, `InvoiceDetails.tsx`, `RecurringInvoices.tsx`, `PaymentLinks.tsx`

### البيانات المعروضة
| العنصر | الوصف | UI File | Endpoint | Response path | Status |
|---|---|---|---|---|---|
| قائمة الفواتير | جدول + بحث + تبويبات | `Invoices.tsx:51-69`، `services/invoices.service.ts:126-198` | `GET /merchant/invoices {page,limit,status,customerPhone}` | `data[]`, `pagination.{page,limit,total,totalPages}` | ⚠️ لا `search` ولا status `pending/overdue` في الـ DTO → فلترة client-side على أحدث 100؛ الأخطاء تُبتلع (`:194-197`) |
| عدادات التبويبات | — | `Invoices.tsx:39-45`، `invoices.service.ts:315-336` | `GET /merchant/invoices/stats` | `data.{total,paid,pending,overdue,draft,...Amount}` | ✅ |
| تفاصيل فاتورة | رأس + بنود | `InvoiceDetails.tsx:31-49`، `invoices.service.ts:204-262` | `GET /merchant/invoices/:id` | `data.invoice`, `data.items[]` | ✅ (تاريخ "أُرسلت" في الـ timeline = `createdAt`، `InvoiceDetails.tsx:124`) |
| الفواتير المتكررة | قائمة + تفاصيل + فواتير مولّدة | `RecurringInvoices.tsx:28-43,483-509`، `services/recurringInvoices.service.ts:104-132` | `GET /merchant/recurring-invoices`، `GET .../:id`، `GET .../:id/invoices` | `data[]`, `pagination.{page,limit,total}` | ⚠️ لغير المالك يرجع 200 `{success:false,"merchant not found!"}` → قائمة فارغة بلا رسالة |
| روابط الدفع | قائمة | `PaymentLinks.tsx:17-28`، `services/paymentLinks.service.ts:97-137` | `GET /merchant/invoices {page:1,limit:100}` + فلترة `type==='instant'` | `data[]` | ⚠️ **لا يوجد `GET /merchant/payment-links`**؛ `total` = عدد الصفحة؛ `usageCount` = `viewCount` |
| QR رابط الدفع | — | `PaymentLinks.tsx:368-411` | لا يوجد | — | ❌ Missing in UI (أيقونة ثابتة؛ "تحميل QR" = `window.print()`) |

### الإجراءات
| الإجراء | الوصف | UI File | Endpoint | Request Body | Status |
|---|---|---|---|---|---|
| إنشاء فاتورة | — | `CreateInvoice.tsx:153-183`، `invoices.service.ts:268-284` | `POST /merchant/invoices` | `{ customerPhone, customerName?, items:[{description,quantity,unitPrice}], taxAmount?, discountAmount?, dueDate?, notes?, sendImmediately? }` | ✅ (`currency` لا يُرسل → `SYP`) |
| تعديل مسودة | — | `CreateInvoice.tsx:125-151` | `PUT /merchant/invoices/:id` | `UpdateInvoiceDto` | ✅ |
| إرسال | مسودة → sent | `Invoices.tsx:141-170` | `POST /merchant/invoices/:id/send` | — | ✅ |
| إلغاء | — | `InvoiceDetails.tsx:188-200` | `POST /merchant/invoices/:id/cancel` | — | ✅ |
| تسجيل دفع يدوي | — | `InvoiceDetails.tsx:147-176` | `POST /merchant/invoices/:id/mark-paid` | `{ method:'cash'|'other', reference?, note?, paidAt? }` | ✅ |
| تذكير بفاتورة | — | `Invoices.tsx:127-134`، `invoices.service.ts:364-380` | `POST /merchant/reminders` | `{ customerPhone, customerName, relatedType:'invoice', relatedId, amount, message, sendAt }` | ✅ |
| حذف مسودة | — | `invoices.service.ts:342` (بلا caller) | `DELETE /merchant/invoices/:id` | — | 🟡 |
| إنشاء فاتورة متكررة | — | `RecurringInvoices.tsx:340-360`، `recurringInvoices.service.ts:149-155` | `POST /merchant/recurring-invoices` | الـ UI: `{name, customerId, amount, frequency, startDate, endDate, sendAuto, sendReminder}` | ⚠️ **يفشل دائماً بـ 400**: المطلوب `recipientPhone` (لا `customerId`)، `autoPay` (لا `sendAuto`)، `notifyBeforeDays` (لا `sendReminder`)، `dayOfWeek`/`dayOfMonth` حسب التكرار، و `startDate` مستقبلي |
| إيقاف/استئناف/إنهاء متكررة | — | `RecurringInvoices.tsx:58-90` | `POST .../:id/pause`، `POST .../:id/resume`، `DELETE .../:id` | — | ✅ |
| تعديل متكررة | — | `recurringInvoices.service.ts:161-167` (بلا caller) | `PUT /merchant/recurring-invoices/:id` | — | 🟡 (الـ payload المجهّز غير مطابق لـ `UpdateRecurringDto` أيضاً) |
| إنشاء رابط دفع | — | `PaymentLinks.tsx:197-221`، `paymentLinks.service.ts:158-189` | `POST /merchant/payment-links` | `{ amount, customerPhone, description?, expiresInHours? }` | ⚠️ `name`→`description`؛ `customerName` لا يُرسل؛ "غير محدود" و"استخدام واحد" كلاهما `expiresInHours=8760` |
| إلغاء رابط دفع | — | `PaymentLinks.tsx:133-140` | `POST /merchant/invoices/:id/cancel` | — | ✅ |

## 1.4 العمليات — `pages/Transactions.tsx`

### البيانات المعروضة
| العنصر | الوصف | UI File | Endpoint | Response path | Status |
|---|---|---|---|---|---|
| كل العمليات | جدول مُرقّم | `Transactions.tsx:123-153`، `services/transactions.service.ts:92-151` | `GET /merchant/transactions {page,limit,startDate,endDate}` | `data.transactions[]`, `data.pagination` | ✅ |
| ملخص | إجمالي/عدد/متوسط/أعلى | `Transactions.tsx:162-165,291-308` | `GET /merchant/transactions/stats?from&to` | `data.{totalAmount,totalTransactions,averageTransaction,highestTransaction}` | ✅ (`completed` فقط، يتجاهل فلاتر الـ UI) |
| تفاصيل عملية | لوحة جانبية / deep link | `Transactions.tsx:104-113,448-599` | `GET /merchant/transactions/:id` | `data` (Payment خام) | ⚠️ لا `customerName/customerPhone/employeeName` في هذا الـ route |

### الإجراءات
| الإجراء | الوصف | UI File | Endpoint | Request Body | Status |
|---|---|---|---|---|---|
| فلترة وبحث | حالة/نوع/طريقة/نص | `Transactions.tsx:246-286` | نفس `GET /merchant/transactions` + فلترة client-side | — | ⚠️ الـ DTO لا يدعم `status/type/method/search`؛ `toTransaction` يثبّت `type:'payment'` (`transactions.service.ts:76`) → فلاتر refund/transfer فارغة دائماً |
| تصدير | CSV | `Transactions.tsx:198-226`، `reports.service.ts:272-301` | `GET /merchant/reports/transactions/export?format=json&from&to` | — | ⚠️ فلاتر type/method/search تُتجاهل؛ يشمل كل الحالات |
| استرجاع | — | `Transactions.tsx:493-506` | `POST /merchant/payments/:id/refund` | `{}` | ✅ |
| طباعة إيصال | — | `Transactions.tsx` | `window.print()` | — | 🟡 (`merchant/receipts/*` غير مستخدم) |

## 1.5 التقارير — `pages/Reports.tsx`, `SalesReport.tsx`, `DailyReport.tsx`, `MonthlyReport.tsx`, `YearlyReport.tsx`, `EmployeeReport.tsx`, `BranchReport.tsx`

| العنصر | الوصف | UI File | Endpoint | Response path | Status |
|---|---|---|---|---|---|
| نظرة عامة | بطاقات + رسم | `Reports.tsx:31-70` | `GET /merchant/stats/sales?period=7d` + `GET /merchant/reports/sales {from,to}` | — | ⚠️ "صافي الربح" = `totalSales * 0.8` وهمي (`Reports.tsx:48`) |
| تقرير المبيعات | فترة مخصصة | `SalesReport.tsx:64-90`، `services/reports.service.ts:90-140` | `GET /merchant/reports/sales {from,to}` | `data.{totalSales,transactionsCount,averageTransaction,highestTransaction,lowestTransaction,byPaymentMethod[],byDay[]}` | ✅ |
| التقرير اليومي | — | `DailyReport.tsx:29-48`، `reports.service.ts:145-178` | `GET /merchant/reports/daily?date` | `data.{date,totalSales,transactionsCount,byHour[],byPaymentMethod[]}` | ⚠️ لا refunds في الـ response → الـ UI يثبّت `refunds:0` و `netSales=sales` (`reports.service.ts:163-165`) |
| التقرير الشهري | — | `MonthlyReport.tsx:22-46`، `reports.service.ts:183-226` | `GET /merchant/reports/monthly {month,year}` ×2 | `data.{totalSales,transactionsCount,byDay[],byWeek[]}` | ✅ |
| حسب الفئة (شهري) | — | `MonthlyReport.tsx:96-97,268-290` | لا يوجد | — | ❌ Missing in Backend (`[]` ثابت) |
| التقرير السنوي | — | `YearlyReport.tsx:37-55`، `reports.service.ts:231-267` | `GET /merchant/reports/yearly {year}` ×2 | `data.{totalSales,transactionsCount,byMonth[]}` | ✅ |
| تقارير الموظفين | أداء كل موظف | `EmployeeReport.tsx:25-74` | `GET /merchant/employees` + `GET /merchant/transactions` | — | ❌ Missing in Backend — `Payment` بلا ربط بالموظف؛ فلترة على `t.employeeId` الذي لا يُعبّأ → فارغ دائماً |
| تقارير الفروع | — | `BranchReport.tsx:26-82`، `branches.service.ts:156-178` | `GET /merchant/branches` + `GET /merchant/branches/:id/stats` | `data.{totalSales,transactionsCount,employeesCount}` | ⚠️ stats كل الأوقات تُعرض كـ `monthSales`؛ `todaySales/todayTransactions = 0` ثابت |
| التقرير المالي | — | `Reports.tsx:125-133` (قريباً) | لا يوجد | — | ❌ Missing in Backend |
| تقرير الوردية اليومي | — | — | `GET /merchant/pos/shifts/reports/daily?date` | `data.{totalRefunds,netSales,byEmployee,...}` | 🟡 (قد لا يكون reachable — انظر 2.16) |

الإجراءات: تصدير كل التقارير عبر `GET /merchant/reports/transactions/export?format=json&from&to` ✅ (CSV يُبنى في المتصفح؛ التصدير يشمل كل الحالات بينما الإجماليات `completed` فقط).

## 1.6 المحفظة — `pages/Wallet.tsx`, `WalletHistory.tsx`

### البيانات المعروضة
| العنصر | الوصف | UI File | Endpoint | Response path | Status |
|---|---|---|---|---|---|
| الرصيد الحالي | — | `Wallet.tsx:117-135` | `GET /merchant/wallet` | `data.balance`, `data.availableBalance`, `data.heldBalance` | ✅ |
| آخر الحركات | 5 حركات | `Wallet.tsx:167-213`، `wallet.service.ts:174-236` | `GET /merchant/wallet` ثم `GET /wallets/:walletId/transactions?page=1&limit=5` | `data.transactions[].{direction,amount,balanceAfter,description,entryId,createdAt}` | ✅ |
| سجل الحركات | صفحة كاملة | `WalletHistory.tsx:32-81` | `GET /wallets/:id/transactions?page=1&limit=50` | نفسه | ⚠️ 50 صف ثابت بلا pagination؛ الـ handler يتجاهل `startDate/endDate/type` (`wallets.controller.ts:306-309`)؛ الفلترة والتصدير client-side |
| الحسابات البنكية | قائمة | `Wallet.tsx:215-260`، `wallet.service.ts:242-317` | `GET /user/bank-accounts` | `data[].{id,bankName,accountNumberMasked,accountHolder,isDefault,isVerified}` | ⚠️ مرتبطة بمحفظة المالك **الشخصية** (USER/SYP) وليس محفظة التاجر؛ بدونها → 400 يُبتلع |

### الإجراءات
| الإجراء | الوصف | UI File | Endpoint | Request Body | Status |
|---|---|---|---|---|---|
| سحب للبنك | — | `Wallet.tsx:92-107,143-152` (معطّل "قريباً")، `wallet.service.ts:359-396` | (مُجهّز) `POST /user/wallet/withdraw` | `{ amount, destinationType:'bank_account', destinationId, description? }` | ❌ Missing in Backend — لا سحب من **merchant wallet** (الموجود للـ USER wallet فقط) |
| إيداع | — | `Wallet.tsx:75-90,153-162` (معطّل) | (مُجهّز) `POST /user/wallet/deposit` | `{ amount, sourceType, sourceId, description? }` | ❌ Missing in Backend (نفس السبب) |
| إضافة حساب بنكي | — | `Wallet.tsx:462-555` | `POST /user/bank-accounts` + `GET /banking/banks` | `{ bankName, bankCode?, accountNumber, accountHolder, ... }` | ⚠️ بعد الإضافة يظهر "•••• " فارغ لأن الـ response فيه `accountNumberMasked` والـ service لا يحوّله |
| حذف/افتراضي/تحقق | — | `wallet.service.ts:323-353` | `DELETE /user/bank-accounts/:id`، `POST .../:id/default`، `POST .../:id/verify` | — | ✅ |

## 1.7 العملاء — `pages/Customers.tsx`, `CustomerDetails.tsx`, `components/AddCustomerModal.tsx`

| العنصر / الإجراء | UI File | Endpoint | Response path / Body | Status |
|---|---|---|---|---|
| قائمة العملاء | `Customers.tsx:44-72`، `services/customers.service.ts:55-88` | `GET /merchant/customers {page,limit,search}` | `data[]`, `pagination.{page,limit,total,totalPages}` | ⚠️ الترتيب client-side (الـ DTO بلا `sortBy`)؛ بطاقات الإيراد/المتوسط/الأفضل من الصفحة الحالية فقط؛ الأخطاء تُبتلع |
| إضافة عميل | `AddCustomerModal.tsx:36-60` | `POST /merchant/customers` | `{ name, phone, email? }` | ⚠️ regex الـ UI `^09\d{8}$` يرفض `+963…` (الـ Backend `^\+?[0-9]{10,15}$`)؛ المودال يُغلق عند الفشل (مثل 409) |
| تفاصيل عميل | `CustomerDetails.tsx:24-40` | `GET /merchant/customers/:id` | `data.{name,phone,email,totalSpent,transactionsCount,lastTransactionAt,tags}` | ⚠️ أي خطأ = "غير موجود" بلا toast |
| عمليات العميل | `CustomerDetails.tsx:43-59`، `customers.service.ts:141-189` | `GET /merchant/customers/:id/transactions` | `data[]` (Payment + `customerWallet`)، `pagination` | ⚠️ أول 20 فقط؛ فلتر الفترة لا يعمل (`:264-275`)؛ **Backend يكشف رصيد محفظة العميل** (انظر الثغرات) |
| تذكيرات/فواتير العميل | — | `GET /merchant/reminders?customerPhone`، `GET /merchant/invoices?customerPhone` | — | 🟡 |
| تعديل/حذف عميل | — | `PATCH`/`DELETE /merchant/customers/:id` | — | 🟡 |

### صفحة التذكيرات — `pages/Reminders.tsx`
| العنصر / الإجراء | UI File | Endpoint | Response / Body | Status |
|---|---|---|---|---|
| قائمة التذكيرات | `Reminders.tsx:26-41`، `services/reminders.service.ts:48-79` | `GET /merchant/reminders {page,limit,status,customerPhone}` | `data[]`, `pagination.{page,limit,total}` | ⚠️ chip `paid` ليس status (`scheduled|sent|failed|cancelled`) → فارغ دائماً؛ لا chip `failed`؛ لا pagination |
| إنشاء تذكير | `Reminders.tsx:47-69` | `POST /merchant/reminders` | `{ customerPhone, amount, message, sendAt }` | ✅ (`sendAt` دائماً now+60s) |
| إلغاء تذكير | `Reminders.tsx:71-80` | `DELETE /merchant/reminders/:id` | — | ✅ |

## 1.8 الموظفين — `pages/Employees.tsx`, `EmployeeDetails.tsx`, `components/AddEmployeeModal.tsx`

| العنصر / الإجراء | UI File | Endpoint | Response / Body | Status |
|---|---|---|---|---|
| قائمة الموظفين | `Employees.tsx:38-67`، `services/employees.service.ts:114-140` | `GET /merchant/employees {role,branchId}` | `data[]` (بلا pagination) | ⚠️ فلتر الحالة client-side؛ الأخطاء تُبتلع (`:136`) |
| إضافة موظف | `AddEmployeeModal.tsx:84-100` | `POST /merchant/employees` | `{ name, phone, email?, role, pinCode, permissions:[], branchId? }` | ✅ |
| عرض الصلاحيات | `EmployeeDetails.tsx:120-127,269-308` | `GET /merchant/employees/:id` | `data.permissions[]` | ✅ |
| تعديل الصلاحيات | `EmployeeDetails.tsx:555-607` | `PUT /merchant/employees/:id` | `{ role }` فقط | ⚠️ تغيير الدور لا يعيد ضبط `employee_permissions`؛ `POST /merchant/employees/:id/permissions` غير مستدعى؛ مفاتيح UI غير موجودة: `pos.discount, customers.view, customers.manage, wallet.view, settings.view` |
| إعادة تعيين PIN | `EmployeeDetails.tsx:480-511` | `PUT /merchant/employees/:id` | `{ pinCode }` | ✅ |
| تعديل الاسم | `EmployeeDetails.tsx:449-477` | `PUT /merchant/employees/:id` | `{ name }` | ✅ |
| تعليق/تفعيل | `EmployeeDetails.tsx:187-205` | `POST .../:id/suspend`، `POST .../:id/activate` | — | ✅ |
| حذف موظف | — | `DELETE /merchant/employees/:id` | — | 🟡 |
| أداء الموظف | `EmployeeDetails.tsx:210-235,362-445`، `Employees.tsx:165-166,237` | (client-side من `/merchant/transactions`) | — | ❌ Missing in Backend — `totalSales=0` ثابت، "أفضل موظف" = `employees[0]` |

## 1.9 الرواتب (Bulk Transfers) — `pages/Payroll.tsx`, `PayrollDetails.tsx`, `components/CreateBulkTransferModal.tsx`

| العنصر / الإجراء | UI File | Endpoint | Response / Body | Status |
|---|---|---|---|---|
| قائمة التحويلات | `Payroll.tsx:25-51`، `services/payroll.service.ts:84-122` | `GET /merchant/bulk-transfers {page,limit,status}` | `data[]`, `pagination.{page,limit,total}` | ⚠️ status `approved` غير موجود بالـ enum؛ type/search client-side؛ الأخطاء تُبتلع |
| إحصائيات | `Payroll.tsx:148-155`، `payroll.service.ts:306-316` | `GET /merchant/bulk-transfers/stats` | `data.{totalTransfers,completedTransfers,totalAmount,totalRecipients,...}` | ⚠️ `totalAmount` يشمل المسودات |
| إنشاء تحويل | `CreateBulkTransferModal.tsx:65-117` | `POST /merchant/bulk-transfers` | `{ name, type, items:[{recipientPhone, recipientName?, amount}] }` | ⚠️ الـ payload مطابق، لكن **لا زر Approve/Execute** → المسودة لا تُنفّذ من اللوحة |
| تفاصيل/سجل | `PayrollDetails.tsx:30-50` | `GET /merchant/bulk-transfers/:id` | `data.bulkTransfer`, `data.items[]` | ✅ |
| إعادة محاولة | `PayrollDetails.tsx:45,184` | `POST .../:id/retry` | — | ✅ |
| اعتماد/تنفيذ | — | `POST .../:id/approve`، `POST .../:id/execute` | — | 🟡 |
| تعديل/بنود/حذف مسودة | — | `PUT .../:id`، `POST .../:id/items`، `DELETE .../:id/items/:itemId`، `DELETE .../:id` | — | 🟡 |
| تصدير | `PayrollDetails.tsx:180` (`window.print()`) | `GET .../:id/export?format=json|csv` | — | 🟡 |

## 1.10 الفروع — `pages/Branches.tsx`, `BranchDetails.tsx`, `components/AddBranchModal.tsx`

| العنصر / الإجراء | UI File | Endpoint | Response / Body | Status |
|---|---|---|---|---|
| قائمة الفروع | `Branches.tsx:30-60`، `services/branches.service.ts:85-95` | `GET /merchant/branches` + N× `GET /merchant/branches/:id/stats` | `data[]` | ⚠️ N+1 طلبات؛ الأخطاء تُبتلع |
| إضافة فرع | `AddBranchModal.tsx:52-86` | `POST /merchant/branches` | `{ name, code, address:{street}, phone?, managerEmployeeId? }` | ⚠️ `onSubmit` غير awaited (`:81-84`) → المودال يُصفّر عند الفشل |
| تعديل اسم | `BranchDetails.tsx:572-584` | `PATCH /merchant/branches/:id` | `UpdateBranchDto` | ✅ |
| إحصائيات الفرع | `BranchDetails.tsx:112-153,212-230,387` | `GET /merchant/branches/:id/stats` + client-side | `data.{totalSales,transactionsCount,employeesCount}` | ⚠️ بلا period؛ `monthSales / 20` (`:387`)؛ chips أسبوع/شهر/سنة لا تعمل |
| حذف/تعطيل | — | `DELETE /merchant/branches/:id`، `PATCH {isActive}` | — | 🟡 |

## 1.11 المطورين — `pages/Developers.tsx`

| العنصر / الإجراء | UI File | Endpoint | Response / Body | Status |
|---|---|---|---|---|
| API Keys (عرض/إنشاء/إلغاء) | `Developers.tsx:37-88,757-858`، `services/developers.service.ts:119-146` | `GET/POST /merchant/api-keys`، `DELETE /merchant/api-keys/:id` | `{ name, permissions:['read'|'write'] }` | ⚠️ الـ gateway يتحقق من `Merchant.apiKeyHash` (`gateway.controller.ts:73-90`) وليس `merchant_api_keys` → المفاتيح المنشأة على الأغلب لا تعمل؛ لا plan gate في الصفحة والـ 403 يُبتلع |
| Webhooks | `Developers.tsx:91-116,425-555,880-1028` | `GET/POST /merchant/webhooks`، `DELETE /merchant/webhooks/:id` | `{ name, url, events[] }` | ⚠️ events غير موجودة بالـ enum (`payment.refunded`, `invoice.*`)؛ لا dispatcher يستخدم `MerchantWebhook`؛ toggle/update 🟡 |
| سجل الطلبات | `Developers.tsx:570-600` | `GET /merchant/api-logs {from,to,page,limit}` | `data[]`, `pagination.{page,limit,total,totalPages}` | ❌ Missing in Backend — `MerchantDeveloperService.logApiRequest` (`merchant-developer.service.ts:189`) بلا أي caller → فارغ دائماً |

## 1.12 الإعدادات — `pages/Settings.tsx`

| العنصر / الإجراء | UI File | Endpoint | Response / Body | Status |
|---|---|---|---|---|
| الملف الشخصي | `Settings.tsx:103-129`، `auth.service.ts:438-456` | `GET/PATCH /users/me` | `{ fullName, email|null }` | ✅ |
| معلومات المتجر | `Settings.tsx:235-290`، `auth.service.ts:466-500` | `GET/PATCH /merchant/profile` | `{ businessNameAr, contactEmail, contactPhone, address }` | ✅ (رفع الشعار معطّل رغم وجود `logo`) |
| الإشعارات | `Settings.tsx:493-610` | `GET/PATCH /notifications/settings` | 6 booleans | ⚠️ تُحفظ لكن لا يقرأها أي sender |
| الأمان: تسجيل خروج الكل | `Settings.tsx:427-440` | `POST /auth/logout-all` | — | ✅ |
| الأمان: تغيير PIN / الجلسات / الأجهزة | `Settings.tsx:457,471-487` | `POST /auth/pin/change/request|confirm`، `GET/DELETE /users/me/sessions`، `GET /users/me/devices` | — | 🟡 |
| الاشتراك | `Settings.tsx:612-719` | Static (`$99`, `•••• 4242`, `12/26`) | — | ❌ Missing in Backend (`merchant-plans` بلا controller) |
| الإيصال | `Settings.tsx:721-826` | `GET/PATCH /merchant/receipt-settings` | — | ❌ Missing in Backend (404 يُبتلع لقيم ثابتة؛ الحفظ يفشل دائماً) |

## 1.13 صفحات إضافية

| الصفحة | UI File | Endpoint | Status |
|---|---|---|---|
| الإشعارات | `pages/Notifications.tsx:15-75`، `services/notifications.service.ts` | `GET /notifications?limit=100`، `POST /notifications/:id/read`، `POST /notifications/read-all`، `DELETE /notifications/:id` | ✅ (`DELETE /notifications/all` 🟡) |
| فئات العمليات | `pages/TransactionCategories.tsx:24-85`، `services/categories.service.ts` | `GET/POST /merchant/categories`، `PUT/DELETE /merchant/categories/:id`، `GET /categories/system` | ✅ |
| سجل النشاط | `pages/ActivityLog.tsx:103-122` | `GET /users/activity` | ❌ Missing in Backend (الموجود فقط `admin/audit-logs`) |

---

# القسم 2: تفاصيل كل Endpoint

## 2.0 الـ Headers المشتركة

| Header | القيمة | من يرسله | ملاحظات |
|---|---|---|---|
| `Authorization` | `Bearer <accessToken>` | `api.ts:147-149` | يقرأه `JwtAuthGuard` (`libs/auth/src/guards/jwt.guard.ts`) |
| `Content-Type` | `application/json` | `api.ts:142` | — |
| `X-Device-Id` | `web_<uuid>` | `api.ts:40` | مطلوب فعلياً فقط لـ `auth/register` و `auth/login` (عبر `@DeviceInfo()`)؛ مع `X-Device-Type` ∈ `ios|android|web` |
| `X-Device-Type` | `web` | `api.ts:41` | — |
| `X-Device-Name`, `X-Os-Version`, `X-App-Version` | — | `api.ts:42-44` | اختيارية |
| `X-Pin-Token` | pinToken من `POST /auth/pin/verify` | **لا يُرسل من الـ FE** | مذكور في `@RequiresPin` لكن **`PinGuard` غير مطبّق** — لا يُفرض |
| `X-Idempotency-Key` | — | لا يُرسل | يُقرأ في `POST /pay/:token` (اختياري) |

**أخطاء الـ JWT (401)** من `JwtAuthGuard`: `Access token required` • `Token has been revoked` • `Invalid or expired access token` • `Session expired or invalid` • `Invalid or expired token` (يشمل الجهاز المحظور).
**`RolesGuard` (403):** `User not authenticated` • `Insufficient permissions`.
**`KycLevelGuard` (403):** `{ message:'KYC level insufficient', requiredLevel, currentLevel }`.
**`PlanGuard` (403)** (`libs/features/src/merchant-plans/guards/plan.guard.ts`): `Authentication required` • `Merchant account required` • `Your subscription has expired. Please renew to access this feature.` • `This feature requires the <plan> plan. Please upgrade your subscription.`
**`PermissionGuard` (403)** (`libs/features/src/employees/guards/permission.guard.ts`): `Authentication required` • `Merchant account required` • `Missing required permissions: <list>`.
**Validation (400):** شكل NestJS القياسي `{ statusCode:400, message: string[], error:'Bad Request' }`.

**اختصارات الـ Guards في الجداول:** `R+P` = `@Roles(MERCHANT)` + `PlanGuard` + `@RequirePlan(pos)` • `Perm(x)` = `PermissionGuard` + `@RequirePermission('x')` • `Plan(ent)` = `PlanGuard` + `@RequirePlan(enterprise)`.

## 2.1 Auth — `apps/api/src/modules/auth/auth.controller.ts`

| Method & Path | Guards | Body DTO | Success Response | Errors |
|---|---|---|---|---|
| `POST /api/v1/auth/otp/request` | `@Public` | `RequestOtpDto`: `phone` (req, `/^\+?[0-9]{10,15}$/`), `purpose` (req, `login|register|reset_pin|pin_change|verify_phone|transaction`) | 200 `{success, message, data:{expiresIn, attemptsRemaining}}` | 409 `Phone number already registered`؛ 400 `Invalid request`؛ 401 `Account is blocked`؛ 429 cooldown/daily limit |
| `POST /api/v1/auth/otp/verify` | `@Public` | `VerifyOtpDto`: `phone`, `code` (`Length 4-8`), `purpose` | 200 `{success, data:{otpToken}}` | **200 `{success:false, message:'Invalid OTP', data:{attemptsRemaining}}`**؛ 400 expired/used؛ 429 |
| `POST /api/v1/auth/register` | `@Public` + device headers | `RegisterDto`: `otpToken` (req), `fullName` (req, 2-100), `email` (req), `password?` (min 8) | 201 `{success, data:{user:{id,phone,status}, tokens, requiresPinSetup:true}}` | **201 `{success:false,'Device information required'}`**؛ 401 OTP token؛ 409 phone/email؛ 400 device limit |
| `POST /api/v1/auth/login` | `@Public` + device headers | `LoginDto`: `otpToken` | 200 `{success, data:{user:{id,phone,fullName,status,kycLevel}, tokens, device:{isTrusted,requiresVerification}}}` | **200 `{success:false,'Device information required'}`**؛ 401 `Invalid credentials` / `Account is not active` / `Device is blocked` |
| `POST /api/v1/auth/login/password` | `@Public` | `PasswordLoginDto`: `email`, `password` (min 8) | 200 `{success, data:{user, tokens}}` | 401 `Invalid credentials` / `Account is not active` / `Password not set. Use OTP login instead.` |
| `POST /api/v1/auth/refresh` | `@Public` | `RefreshTokenDto`: `refreshToken` | 200 `{success, data:{accessToken, refreshToken, expiresIn, tokenType:'Bearer'}}` (rotation) | 401 `Invalid refresh token` / `Token reuse detected. All sessions invalidated.` / ... |
| `POST /api/v1/auth/logout` | JWT | — | 200 `{success, message}` | — |
| `POST /api/v1/auth/logout-all` | JWT | — | 200 `{success, data:{terminatedSessions}}` | — |
| `POST /api/v1/auth/pin/change/request` | JWT | — | 200 `{success, data:{expiresIn}}` | 400 `PIN not set. Please set PIN first.`؛ 429 |
| `POST /api/v1/auth/pin/change/confirm` | JWT | `ChangePinWithOtpDto`: `otp` (4-8), `currentPin`, `newPin`, `confirmNewPin` (4-6 digits) | 200 `{success, message}` | 400 `New PINs do not match` / `Invalid or expired OTP`؛ 401 `Current PIN is incorrect`؛ 403 PIN locked |
| `POST /api/v1/auth/pin/verify` | JWT | `VerifyPinDto`: `pin`, `action` (`transfer|payment|qr_payment|bill_payment|bank_withdrawal|withdraw`), `amount?` (string) | `{success, data:{pinToken, expiresIn}}` | — |
| `GET /api/v1/auth/session` | JWT | — | 200 `{success, data: ISessionInfo | null}` | — |

## 2.2 Users — `apps/api/src/modules/users/users.controller.ts` (JWT)

| Method & Path | Body / Query | Success Response | Errors |
|---|---|---|---|
| `GET /api/v1/users/me` | — | `{success, data:{id,phone,phoneVerified,email,emailVerified,fullName,fullNameAr,kycLevel,kycStatus,status,language,timezone,lastLoginAt,createdAt}}` | — |
| `PATCH /api/v1/users/me` | `UpdateProfileDto`: `fullName?` (2-100), `fullNameAr?`, `email?`, `language?` (2-5), `timezone?` | `{success, message:'Profile updated successfully'}` | **200 `{success:false,'User not found'}` / `{success:false,'Email already in use'}`** |
| `GET /api/v1/users/me/sessions` | — | `{success, data:[{sessionId,deviceId,deviceInfo:{deviceType,deviceName},ipAddress,createdAt,lastActiveAt,isActive}]}` | — |
| `DELETE /api/v1/users/me/sessions/:id` | — | `{success, message}` | **200 `{success:false,'Cannot revoke current session. Use logout instead.'}` / `'Session not found'`** |
| `GET /api/v1/users/me/devices` | — | `{success, data:[{id,deviceId,deviceName,osVersion,appVersion,isTrusted,isPrimary,status,lastUsedAt,createdAt}]}` | — |
| `GET /api/v1/users/activity` | — | — | ❌ **غير موجود** (404) |

## 2.3 Merchant core — `apps/api/src/modules/merchant/merchant.controller.ts`

| Method & Path | Guards | Body / Query | Success Response | Errors |
|---|---|---|---|---|
| `POST /api/v1/merchant/register` | JWT | `RegisterMerchantDto`: `businessName` (req, 2-100), `businessNameAr?`, `businessType` (req), `categoryCode?`, `registrationNumber?`, `taxId?`, `address?` (object), `contactEmail?`, `contactPhone` (req, regex) | 201 `{success, data:{merchantId, merchantCode, status:'pending'}}` | **201 `{success:false,'Already registered as merchant'}`** |
| `GET /api/v1/merchant/profile` | `@Roles(MERCHANT)` | — | `{success, data:{id,merchantCode,businessName,businessNameAr,businessType,status,feeRate,settlementCycle,contactPhone,contactEmail,address,logoUrl,planType,createdAt}}` | 403 `Not a merchant` |
| `PATCH /api/v1/merchant/profile` | R+P | `UpdateMerchantDto`: `businessNameAr?`, `address?` (object), `contactEmail?`, `contactPhone?`, `logo?` (`IsUrl`) — **`businessName` مرفوض** | `{success, message:'Profile updated'}` | 400 |
| `GET /api/v1/merchant/wallet` | R+P | — | `{success, data:{walletId, currency, balance, availableBalance, heldBalance}}` (strings) | **200 `{success:false,'Wallet not found'}`** |
| `GET /api/v1/merchant/transactions` | R+P | `ListTransactionsDto`: `page?` (≥1), `limit?` (1-100, default 20), `startDate?`, `endDate?` (`IsDateString`) — **لا status/type/method/search/employeeId/branchId** | `{success, data:{transactions:[Payment + customerName + customerPhone], pagination:{page,limit,total,totalPages}}}` | 400 لأي query إضافي |
| `GET /api/v1/merchant/transactions/stats` | R+P | `from?`, `to?` (raw; default آخر 30 يوم) | `{success, data:{totalAmount, totalTransactions, averageTransaction, highestTransaction}}` (numbers، `completed` فقط) | — |
| `GET /api/v1/merchant/transactions/:id` | R+P, `ParseUUIDPipe` | — | `{success, data: Payment}` (بلا customer fields) | 400 UUID؛ **200 `{success:false,'Transaction not found'}`** |
| `POST /api/v1/merchant/payments/request` | R+P | `CreatePaymentRequestDto`: `amount` (**string** `/^[0-9]+(\.[0-9]{1,2})?$/`), `currency?` (3), `description?` (≤255), `reference?`, `expiresIn?` (60-86400، default 3600) | 201 `{success, data:{requestId, qrCode (base64), paymentLink:'navapay://pay/<requestId>', expiresAt}}` — لا يُحفظ شيء بالـ DB | 403 `Not a merchant` |
| `GET /api/v1/merchant/payments/sessions/:id` | R+P | — | `{success, data:{requestId, status:'pending'|'completed'|'failed', amount, transactionId, completedAt}}` (يبحث بـ `Payment.orderId`) | غير موجود = `pending` |
| `DELETE /api/v1/merchant/payments/sessions/:id` | R+P | — | `{success, data:{requestId, status:'cancelled'}}` | **200 `{success:false}`** مع `status:'not_found'|'completed'` |
| `POST /api/v1/merchant/payments/:id/refund` | R+P, `ParseUUIDPipe` | `MerchantRefundPaymentRequestDto`: `amount?` (string regex), `reason?` (≤500) | 201 `{success, data:{refundId, status, amount}}` | 404 `Payment not found`؛ 400 status/window/fully refunded/exceeds؛ 409 wallet lock |
| `GET /api/v1/merchant/stats/today` | R+P (cache 120s) | — | `{success, data:{sales, salesChange, transactionsCount, transactionsChange, averageTransaction, newCustomers}}` (numbers) | — |
| `GET /api/v1/merchant/stats/sales` | R+P (cache 300s) | `period?`: `7d` (default) `|30d|90d` | `{success, data:[{date:'YYYY-MM-DD', amount:number}]}` | — |
| `GET /api/v1/merchant/pos/devices` | R+P | — | `{success, data:[{id,terminalId,name,model,status,isActivated,lastHeartbeat,createdAt}]}` | — |
| `POST /api/v1/merchant/pos/devices` | R+P | `RegisterPosDeviceDto`: `name` (req, 2-50), `model?`, `serialNumber?`, `location?` | 201 `{success, data:{deviceId, terminalId, activationCode}}` | — |
| `DELETE /api/v1/merchant/pos/devices/:id` | R+P | — | `{success, message}` (حتى لو لم يُحذف شيء) | — |
| `POST /api/v1/merchant/pos/login` *(employees.controller.ts:191)* | JWT + `PlanGuard(pos)` | `PosLoginDto`: `phone` (req, `/^[0-9+]+$/`), `pinCode` (req, digits ≤6) | 201 `{success, data:{employee:{id,name,phone,role}, permissions:string[]}}` — **بلا tokens** | 401 `Invalid credentials`؛ 403 `Employee account is not active` / `PIN code not set for this employee` |

**Payment entity fields:** `id, referenceNumber, merchantId, customerWalletId, merchantWalletId, amount, feeAmount, netAmount, refundedAmount (strings), currency, paymentMethod, status, orderId, orderDescription, idempotencyKey, ledgerEntryId, initiatedBy, refundReason, refundedAt, failureReason, failedAt, metadata, createdAt, updatedAt, completedAt, merchantCustomerId, branchId` — **لا يوجد `employeeId`**.

## 2.4 Wallets & Banking

| Method & Path | Guards | Body / Query | Success Response | Errors |
|---|---|---|---|---|
| `GET /api/v1/wallets/:id/transactions` (`wallets.controller.ts:289`) | JWT، `ParseUUIDPipe`، ملكية مباشرة أو عبر التاجر | `GetTransactionsDto`: `page?`, `limit?` (≤100), `startDate?`, `endDate?`, `type?` — **الـ handler يستخدم `page/limit` فقط** | `{success, data:{transactions:[{id,entryId,walletId,direction:'debit'|'credit',amount,balanceBefore,balanceAfter,description,sequence,createdAt}], pagination}}` | 404 `Wallet <id> not found`؛ 403 `Access denied` |
| `GET /api/v1/user/bank-accounts` (`banking.controller.ts:69`) | JWT | — | `{success, data:[{id,bankName,bankCode,accountNumberMasked,iban,accountHolder,nickname,isDefault,isVerified,verifiedAt,createdAt}]}` | 400 `User wallet not found` (لا محفظة USER/SYP) |
| `POST /api/v1/user/bank-accounts` | JWT | `CreateBankAccountDto`: `bankName` (req ≤100), `bankCode?`, `branchName?`, `accountNumber` (req ≤50), `iban?` (`/^[A-Z]{2}[0-9A-Z]+$/`), `accountHolder` (req), `nickname?`, `isDefault?` | 201 `{success, data:{id,bankName,accountNumberMasked,accountHolder,nickname,isDefault,isVerified:false,createdAt}}` | 400 `Maximum N bank accounts allowed` |
| `DELETE /api/v1/user/bank-accounts/:id` | JWT | — | `{success, message}` | 404؛ 400 pending transactions |
| `POST /api/v1/user/bank-accounts/:id/default` | JWT | — | 201 `{success, message}` | 404 |
| `POST /api/v1/user/bank-accounts/:id/verify` | JWT | — | 201 `{success, data:{isVerified, verifiedAt}}` | 404 |
| `POST /api/v1/user/wallet/withdraw` | JWT (**لا PIN**) | `WithdrawDto`: `amount` (number ≥50000)، `destinationType` (`bank_account|bank_card`)، `destinationId` (UUID)، `description?` | 201 `{success, data:{transactionId, internalReference, amount, fees, netAmount, status, requiresApproval, estimatedCompletion}}` | 400 min/insufficient/verified required؛ 404 — **يسحب من USER wallet وليس merchant wallet** |
| `POST /api/v1/user/wallet/deposit` | JWT | `DepositDto`: `amount` (≥10000)، `sourceType`، `sourceId` (UUID)، `description?` | 201 `{success, data:{transactionId, internalReference, amount, fees, netAmount, status}}` | 400/404 |
| `GET /api/v1/banking/banks` (`banking-alias.controller.ts:296`) | JWT | — | `{success, data:[{code,name,nameAr,swift}]}` (15 بنك ثابتة) | — |
| `POST /api/v1/transfers/bank-withdrawal` (`transfers.controller.ts:221`) | JWT + `@RequiresKycLevel(1)` + `@RequiresPin` (**غير مفروض**) | `BankOperationRequestDto`: `bankAccountId` (string)، `amount` (string regex)، `currency?` | 201 `{success, data:{transactionId, internalReference, amount, currency, bankAccountId, status, requiresApproval}}` | 403 KYC؛ أخطاء withdraw |

## 2.5 Invoicing — `libs/features/src/invoicing/invoicing.controller.ts` (لا `@Roles`)

**Invoice:** `id, invoiceNumber, merchantId, customerPhone, customerName, type ('instant'|'standard'|'recurring_generated'), status ('draft'|'sent'|'viewed'|'paid'|'cancelled'|'expired'), subtotal, taxAmount, discountAmount, totalAmount (strings), currency, dueDate, paidAt, paymentLinkToken, paymentLinkExpiresAt, notes, metadata, transferId, createdAt, updatedAt` • **InvoiceItem:** `id, invoiceId, description, quantity, unitPrice, total, sortOrder`.

| Method & Path | Guards | Body / Query | Success Response | Errors |
|---|---|---|---|---|
| `POST /api/v1/merchant/invoices` | `Perm(invoices.create)` | `CreateInvoiceDto`: `customerPhone` (req ≤20 `/^[0-9+]+$/`), `customerName?`, `type?`, `items` (req: `[{description (req ≤500), quantity (≥0.01), unitPrice (≥0)}]`), `taxAmount?`, `discountAmount?`, `currency?` (default SYP), `dueDate?`, `notes?`, `metadata?`, `sendImmediately?` | 201 `{success, data: Invoice}` | 400 |
| `GET /api/v1/merchant/invoices/stats` | `Perm(invoices.view)` | — | `{success, data:{total,paid,pending,overdue,draft,totalAmount,paidAmount,pendingAmount,overdueAmount}}` (numbers) | — |
| `GET /api/v1/merchant/invoices` | `Perm(invoices.view)` | `ListInvoicesQueryDto`: `status?` (enum)، `customerPhone?`، `page?`، `limit?` (≤100) — **لا `search`** | `{success, data: Invoice[], pagination:{page,limit,total,totalPages}}` | 400 |
| `GET /api/v1/merchant/invoices/:id` | `Perm(invoices.view)` | — | `{success, data:{invoice, items[]}}` | 404 `Invoice not found` |
| `PUT /api/v1/merchant/invoices/:id` | `Perm(invoices.create)` | `UpdateInvoiceDto`: `customerPhone?`, `customerName?`, `items?`, `taxAmount?`, `discountAmount?`, `dueDate?`, `notes?`, `metadata?` (لا `type/currency/sendImmediately`) | `{success, data: Invoice}` | 404؛ 400 `Only draft invoices can be modified` |
| `DELETE /api/v1/merchant/invoices/:id` | `Perm(invoices.create)` | — | `{success, message}` | 404؛ 400 `Only draft invoices can be deleted` |
| `POST /api/v1/merchant/invoices/:id/send` | `Perm(invoices.create)` | — | 201 `{success, data, message}` — تغيير حالة فقط، لا إرسال SMS/push فعلي | 400 `Only draft invoices can be sent` |
| `POST /api/v1/merchant/invoices/:id/cancel` | `Perm(invoices.cancel)` | — | 201 `{success, data, message}` | 400 `Cannot cancel paid or already cancelled invoice` |
| `POST /api/v1/merchant/invoices/:id/mark-paid` | `Perm(invoices.create)` | `MarkInvoicePaidDto`: `method` (req `cash|other`), `reference?` (≤100), `note?` (≤500), `paidAt?` | 201 `{success, data: Invoice, message}` | 400 draft / already paid / future `paidAt` / status changed |
| `POST /api/v1/merchant/payment-links` | `Perm(invoices.create)` | `CreatePaymentLinkDto`: `amount` (req ≥0.01), `customerPhone` (req), `customerName?`, `description?` (≤500), `expiresInHours?` (≥1، default 24) | 201 `{success, data:{invoice, paymentUrl:'/api/v1/pay/<token>'}}` | 400 |
| `GET /api/v1/merchant/payment-links` | — | — | ❌ **غير موجود** | — |
| `GET /api/v1/pay/:token` | `@Public` | — | `{success, data:{invoice (+ merchant entity كامل), items, merchant:{name, logo}}}` | **200 `{success:false, error}`**: not found / already paid / cancelled / expired |
| `POST /api/v1/pay/:token` | JWT | `PayInvoiceDto`: `pin` (req digits ≤6) | 201 `{success, data:{invoiceId, invoiceNumber, amount, currency, transferId, reference, status, completedAt}}` | 403 `Invalid PIN`؛ 404 wallets/merchant |

## 2.6 Recurring invoices — `libs/features/src/recurring/recurring.controller.ts` (**لا Permission/Plan/Roles**؛ المالك فقط عبر `ownerUserId`)

**RecurringPayment:** `id, ownerType, ownerId, recipientType, recipientId, recipientPhone, name, amount, currency, frequency ('daily'|'weekly'|'monthly'|'yearly'), dayOfWeek, dayOfMonth, startDate, endDate, nextExecutionDate, lastExecutedAt, status ('active'|'paused'|'completed'|'cancelled'), autoPay, executionCount, maxExecutions, notifyBeforeDays, metadata, createdAt, updatedAt`.

| Method & Path | Body / Query | Success Response | Errors |
|---|---|---|---|
| `POST /api/v1/merchant/recurring-invoices` | `CreateRecurringDto`: `recipientType?` (`user|merchant`)، **`recipientPhone` (req)**، `name` (req ≤255)، `amount` (req ≥0.01)، `currency?`، `frequency` (req)، `dayOfWeek` (0-6، مطلوب لـ weekly)، `dayOfMonth` (1-31، مطلوب لـ monthly/yearly)، `startDate` (req)، `endDate?`، `autoPay?`، `maxExecutions?`، `notifyBeforeDays?` (0-30)، `metadata?` | 201 `{success, data: RecurringPayment}` | 400 `Start date must be in the future`؛ **201 `{success:true, data:{success:false, message:'user not found'}}`** إذا لم يوجد مستخدم بالهاتف؛ **201 `{success:false,'merchant not found!'}`** لغير المالك |
| `GET /api/v1/merchant/recurring-invoices` | `status?`, `page?`, `limit?` (raw) | `{success, data[], pagination:{page,limit,total}}` (بلا `totalPages`) | **200 `{success:false,'merchant not found!'}`** |
| `GET /api/v1/merchant/recurring-invoices/:id` | — | `{success, data}` | 404 |
| `GET /api/v1/merchant/recurring-invoices/:id/invoices` | `page?`, `limit?` | `{success, data: Payment[], pagination}` | 404 |
| `PUT /api/v1/merchant/recurring-invoices/:id` | `UpdateRecurringDto`: `recipientPhone?`, `name?`, `amount?`, `endDate?`, `autoPay?`, `maxExecutions?`, `notifyBeforeDays?`, `metadata?` (لا `frequency/startDate/...`) | `{success, data}` | 404؛ 400 cancelled/completed |
| `POST .../:id/pause` | — | 201 `{success, data}` | 400 `Only active recurring payments can be paused` |
| `POST .../:id/resume` | — | 201 `{success, data}` | 400 `Only paused recurring payments can be resumed` |
| `DELETE .../:id` | — | `{success, message}` (soft cancel) | 400 already cancelled |

## 2.7 Reminders — `libs/features/src/reminders/reminders.controller.ts`

**PaymentReminder:** `id, merchantId, customerPhone, customerName, relatedType ('invoice'|'custom'), relatedId, amount, message, sendAt, status ('scheduled'|'sent'|'failed'|'cancelled'), sentAt, errorMessage, createdAt`.

| Method & Path | Guards | Body / Query | Success Response | Errors |
|---|---|---|---|---|
| `POST /api/v1/merchant/reminders` | `Perm(invoices.create)` | `CreateReminderDto`: `customerPhone` (req)، `customerName?`، `relatedType?`، `relatedId?` (UUID)، `amount` (req ≥0.01)، `message` (req)، `sendAt` (req ISO) | 201 `{success, data}` | 400 `Send date must be in the future` |
| `GET /api/v1/merchant/reminders` | `Perm(invoices.view)` | `status?`, `customerPhone?`, `page?`, `limit?` (raw) | `{success, data[], pagination:{page,limit,total}}` | — |
| `GET /api/v1/merchant/reminders/:id` | `Perm(invoices.view)` | — | `{success, data}` | 404 |
| `DELETE /api/v1/merchant/reminders/:id` | `Perm(invoices.cancel)` | — | `{success, message}` | 400 `Only scheduled reminders can be cancelled` |

## 2.8 Customers — `libs/features/src/merchant-customers/merchant-customers.controller.ts` (كلها `Perm(pos.access)`)

**MerchantCustomer:** `id, merchantId, userId, name, phone, email, totalSpent (string 4dp), transactionsCount, lastTransactionAt, notes, tags[], metadata, createdAt, updatedAt`.

| Method & Path | Body / Query | Success Response | Errors |
|---|---|---|---|
| `POST /api/v1/merchant/customers` | `CreateCustomerDto`: `name` (req 2-255)، `phone` (req `/^\+?[0-9]{10,15}$/`)، `email?`، `notes?`، `tags?` | 201 `{success, data}` | 409 `Customer with this phone already exists` |
| `GET /api/v1/merchant/customers` | `ListCustomersDto`: `search?`, `tag?`, `page?`, `limit?` (cap 100) — لا sort | `{success, data[], pagination:{page,limit,total,totalPages}}` | — |
| `GET /api/v1/merchant/customers/:id` | — | `{success, data}` | 404 |
| `PATCH /api/v1/merchant/customers/:id` | `UpdateCustomerDto`: `name?`, `email?`, `notes?`, `tags?` (**لا `phone`**) | `{success, data}` | 404؛ 400 |
| `DELETE /api/v1/merchant/customers/:id` | — | `{success, message}` (hard delete) | 404 |
| `GET /api/v1/merchant/customers/:id/transactions` | `page?`, `limit?` | `{success, data: (Payment + customerWallet)[], pagination}` — ⚠️ يتضمن كيان `Wallet` الكامل للعميل (أرصدة) | 404 |

## 2.9 Employees — `libs/features/src/employees/employees.controller.ts` (كلها `Perm(employees.manage)`، **بلا PlanGuard**)

**Employee (raw entity):** `id, merchantId, phone, name, email, pinCode (bcrypt hash — يُرجع في الـ response!), role ('owner'|'admin'|'manager'|'cashier'|'accountant'), status ('active'|'inactive'|'suspended'), branchId, lastLoginAt, createdAt, updatedAt`.

| Method & Path | Body / Query | Success Response | Errors |
|---|---|---|---|
| `POST /api/v1/merchant/employees` | `CreateEmployeeDto`: `phone` (req `/^[0-9+]+$/`)، `name` (req ≤100)، `email?`، `pinCode?` (4-6 digits)، `role` (req)، `branchId?`، `permissions?` (فارغة → defaults الدور) | 201 `{success, data: Employee}` | 409 `Employee with this phone already exists` / `Invalid permissions: ...` (بعد حفظ الموظف) |
| `GET /api/v1/merchant/employees` | `ListEmployeesQueryDto`: `status?`, `role?`, `branchId?` | `{success, data: Employee[]}` (بلا pagination) | — |
| `GET /api/v1/merchant/employees/permissions` | — | `{success, data: EMPLOYEE_PERMISSIONS}` | — |
| `GET /api/v1/merchant/employees/:id` | — | `{success, data: Employee & {permissions: string[]}}` | 404 |
| `PUT /api/v1/merchant/employees/:id` | `UpdateEmployeeDto`: `name?`, `email?`, `pinCode?`, `role?`, `status?`, `branchId?` (**لا `phone`**) | `{success, data}` — لا يعيد ضبط الصلاحيات | 404؛ 403 `Cannot change owner role` |
| `DELETE /api/v1/merchant/employees/:id` | — | `{success, message}` | 404؛ 403 `Cannot delete owner` |
| `POST /api/v1/merchant/employees/:id/permissions` | `AssignPermissionsDto`: `permissions` (req, non-empty string[]) — يستبدل | `{success, data:[{id,employeeId,permission,grantedAt,grantedBy}]}` | 404؛ 409 `Invalid permissions` (بعد حذف القديمة!) |
| `POST /api/v1/merchant/employees/:id/suspend` | — | `{success, data}` | 403 `Cannot suspend owner` |
| `POST /api/v1/merchant/employees/:id/activate` | — | `{success, data}` | 404 |

## 2.10 Bulk Transfers — `libs/features/src/bulk-transfer/bulk-transfer.controller.ts` (`Plan(ent)` على مستوى الـ class)

**BulkTransfer:** `id, merchantId, name, type ('payroll'|'suppliers'|'refunds'|'other'), status ('draft'|'pending'|'processing'|'completed'|'partially_failed'|'failed'), totalAmount (string), totalItems, successfulItems, failedItems, currency, scheduledAt, startedAt, completedAt, createdBy, approvedBy, notes, createdAt, updatedAt` • **Item:** `id, bulkTransferId, recipientPhone, recipientName, amount, status ('pending'|'processing'|'success'|'failed'), transferId, errorMessage, processedAt`.

| Method & Path | Permission | Body / Query | Success Response | Errors |
|---|---|---|---|---|
| `POST /api/v1/merchant/bulk-transfers` | `bulk.create` | `CreateBulkTransferDto`: `name` (req)، `type` (req)، `currency?`، `scheduledAt?`، `notes?`، `items?: [{recipientPhone (req), recipientName?, amount (number ≥0.01)}]` | `{success, data: BulkTransfer}` (status `draft`) | 400 |
| `GET /api/v1/merchant/bulk-transfers` | `bulk.create` | `status?`, `page?`, `limit?` (raw) | `{success, data[], pagination:{page,limit,total}}` | — |
| `GET /api/v1/merchant/bulk-transfers/stats` | `bulk.create` | — | `{success, data:{totalTransfers,draftTransfers,pendingTransfers,completedTransfers,failedTransfers,totalAmount,totalRecipients,successfulRecipients,failedRecipients}}` (numbers) | — |
| `GET /api/v1/merchant/bulk-transfers/:id` | `bulk.create` | — | `{success, data:{bulkTransfer, items[]}}` | 404 |
| `PUT /api/v1/merchant/bulk-transfers/:id` | `bulk.create` | `UpdateBulkTransferDto` (partial؛ يطبّق `name/type/scheduledAt/notes` فقط) | `{success, data}` | 400 `Only draft bulk transfers can be modified` |
| `POST .../:id/items` | `bulk.create` | `{ items: [...] }` (≥1) | `{success, data: Item[]}` | 400 non-draft |
| `DELETE .../:id/items/:itemId` | `bulk.create` | — | `{success, message}` | 400/404 |
| `POST .../:id/approve` | `bulk.approve` | — | `{success, data}` (→ `pending`) | 400 not draft / no items |
| `POST .../:id/execute` | `bulk.approve` | — | `{success, data, message:'Bulk transfer execution started'}` (async) | 400 not ready / no items |
| `DELETE .../:id` | `bulk.create` | — | `{success, message}` | 400 (مسودات فقط) |
| `POST .../:id/retry` | `bulk.approve` | — | `{success, data, message}` | 400 (failed/partially_failed فقط) |
| `GET .../:id/export?format=json|csv` | `reports.export` | `format?` | JSON: `{success, data:[{recipientPhone,recipientName,amount,status,errorMessage,processedAt}]}` • CSV: `text/csv` attachment | 404 |

## 2.11 Branches — `libs/features/src/merchant-branches/merchant-branches.controller.ts` (`Plan(ent)` class-level)

**Branch:** `id, merchantId, name, code, address (object), phone, email, managerEmployeeId, isMain, isActive, operatingHours, metadata, createdAt, updatedAt`.

| Method & Path | Permission | Body | Success Response | Errors |
|---|---|---|---|---|
| `POST /api/v1/merchant/branches` | `settings.manage` | `CreateBranchDto`: `name` (req 2-255)، `code` (req 2-20)، `address?` (object)، `phone?` (`/^\+?[0-9]{10,15}$/`)، `email?`، `managerEmployeeId?`، `isMain?`، `operatingHours?` | `{success, data: Branch}` | 409 `Branch with this code already exists` |
| `GET /api/v1/merchant/branches` | `dashboard.view` | — | `{success, data: Branch[]}` | — |
| `GET /api/v1/merchant/branches/:id/stats` | `reports.view` | — | `{success, data:{totalSales (string, all-time SUM(net_amount)), transactionsCount, employeesCount}}` — **بلا period** | 404 |
| `GET /api/v1/merchant/branches/:id` | `dashboard.view` | — | `{success, data}` | 404 |
| `PATCH /api/v1/merchant/branches/:id` | `settings.manage` | `UpdateBranchDto` (نفس الحقول optional + `isActive`؛ **لا `code`**) | `{success, data}` | 404 |
| `DELETE /api/v1/merchant/branches/:id` | `settings.manage` | — | `{success, message}` | 404 |

## 2.12 Reports — `libs/features/src/merchant-reports/merchant-reports.controller.ts` (كلها `Perm(reports.view)`؛ query raw strings)

| Method & Path | Query | Success Response |
|---|---|---|
| `GET /api/v1/merchant/reports/sales` | `from?` (default −30d), `to?` | `{success, data:{totalSales, transactionsCount, averageTransaction, highestTransaction, lowestTransaction, byPaymentMethod:[{method,amount,count}], byDay:[{day:'YYYY-MM-DD',amount,count}]}}` (المبالغ strings 2dp؛ cache 5m) |
| `GET /api/v1/merchant/reports/daily` | `date?` | `{success, data:{date, totalSales, transactionsCount, byHour:[{hour,amount,count}], byPaymentMethod[]}}` — **لا refunds** |
| `GET /api/v1/merchant/reports/monthly` | `month?` (1-12), `year?` | `{success, data:{month, year, totalSales, transactionsCount, byDay:[{day:number,amount,count}], byWeek:[{week,amount,count}]}}` |
| `GET /api/v1/merchant/reports/yearly` | `year?` | `{success, data:{year, totalSales, transactionsCount, byMonth:[{month,amount,count}]}}` |
| `GET /api/v1/merchant/reports/transactions/export` | `format?` (`json`، وأي قيمة أخرى بما فيها `xlsx` → CSV)، `from?`، `to?` | JSON: مصفوفة خام snake_case `[{reference_number, amount, currency, fee_amount, net_amount, payment_method, status, created_at, completed_at}]` — **غير مُغلّفة بـ `{success}`**؛ CSV: `text/csv` attachment |

أخطاء: تاريخ غير صالح → `RangeError` → 500 (sales/daily/export). كل التقارير تحسب `status='completed'` فقط؛ التصدير يشمل كل الحالات.

## 2.13 Developer — `libs/features/src/merchant-developer/merchant-developer.controller.ts` (`Plan(ent)` class-level)

| Method & Path | Permission | Body / Query | Success Response | Errors |
|---|---|---|---|---|
| `GET /api/v1/merchant/api-keys` | `settings.manage` | — | `{success, data:[{id,name,lastFour,permissions,isActive,lastUsedAt,expiresAt,createdAt}]}` | — |
| `POST /api/v1/merchant/api-keys` | `settings.manage` | `CreateApiKeyDto`: `name` (req 2-100)، `permissions?` (string[]، default `['*']`)، `expiresAt?` | `{success, data:{id,name,secretKey ('nava_sk_…'),lastFour,permissions,expiresAt,createdAt}, message}` | — |
| `DELETE /api/v1/merchant/api-keys/:id` | `settings.manage` | — | `{success, message}` (soft revoke) | 404 |
| `GET /api/v1/merchant/webhooks` | `settings.manage` | — | `{success, data:[{id,name,url,secret,events,isActive,lastTriggeredAt,successCount,failureCount,createdAt,updatedAt}]}` | — |
| `POST /api/v1/merchant/webhooks` | `settings.manage` | `CreateWebhookDto`: `name` (req)، `url` (req `IsUrl`)، `events?` (`WebhookEventType[]`) | `{success, data, message}` | 400 event غير صالح |
| `PATCH /api/v1/merchant/webhooks/:id` | `settings.manage` | `UpdateWebhookDto` (optional) | `{success, data}` | 404 |
| `DELETE /api/v1/merchant/webhooks/:id` | `settings.manage` | — | `{success, message}` | 404 |
| `PATCH /api/v1/merchant/webhooks/:id/toggle` | `settings.manage` | `{ isActive: boolean }` (req) | `{success, data}` | 404 |
| `GET /api/v1/merchant/api-logs` | `reports.view` | `from?`, `to?` (الاثنان معاً)، `page?`، `limit?` (default 50) | `{success, data:[{id,merchantId,apiKeyId,method,path,statusCode,requestBody,responseBody,ipAddress,userAgent,durationMs,createdAt}], pagination:{page,limit,total,totalPages}}` — **فارغ دائماً** | — |

**`WebhookEventType`** (`libs/integrations/src/webhooks/interfaces/webhook.interface.ts`): `payment.created, payment.processing, payment.completed, payment.failed, payment.cancelled, payment.expired, refund.created, refund.processing, refund.completed, refund.failed, transfer.created, transfer.completed, transfer.failed, merchant.verified, merchant.suspended, merchant.activated, checkout.session.created, checkout.session.completed, checkout.session.expired`.

## 2.14 Notifications — `apps/api/src/modules/notifications/notifications.controller.ts` (JWT)

| Method & Path | Body / Query | Success Response | Errors |
|---|---|---|---|
| `GET /api/v1/notifications` | `ListNotificationsDto`: `page?`, `limit?` (≤100)، `unreadOnly?` | `{success, data:{notifications:[{id,type,title,body,status,data,createdAt}], pagination}}` | — |
| `GET /api/v1/notifications/unread-count` | — | `{success, data:{count}}` | — |
| `POST /api/v1/notifications/read-all` | — | 201 `{success, message}` | — |
| `GET /api/v1/notifications/settings` | — | `{success, data:{paymentNotifications,invoiceNotifications,refundNotifications,systemNotifications,emailNotifications,smsNotifications}}` | — |
| `PATCH /api/v1/notifications/settings` | نفس الـ 6 booleans (optional) | `{success, message, data}` | 400 |
| `GET /api/v1/notifications/:id` | — | `{success, data}` | **200 `{success:false,'Notification not found'}`** |
| `POST /api/v1/notifications/:id/read` | — | 201 `{success, message}` | — |
| `DELETE /api/v1/notifications/all` | — | `{success, message}` | — |
| `DELETE /api/v1/notifications/:id` | — | `{success, message}` | — |

## 2.15 Transaction Categories — `libs/features/src/transaction-categories/transaction-categories.controller.ts` (`PlanGuard(pos)` method-level، بلا Permission)

| Method & Path | Body | Success Response | Errors |
|---|---|---|---|
| `POST /api/v1/merchant/categories` | `CreateCategoryDto`: `name` (req ≤100)، `nameAr?`، `icon?`، `color?` (`/^#[0-9A-Fa-f]{6}$/`)، `isIncome?` | 201 `{success, data}` | 400 |
| `GET /api/v1/merchant/categories` | — | `{success, data[]}` (فئات التاجر + system) | — |
| `GET /api/v1/merchant/categories/:id` | — | `{success, data}` | 404 |
| `PUT /api/v1/merchant/categories/:id` | `UpdateCategoryDto` (+ `sortOrder`) | `{success, data}` | 404 (يشمل system) |
| `DELETE /api/v1/merchant/categories/:id` | — | `{success, message}` | 404 |
| `GET /api/v1/categories/system` | — | `{success, data[]}` (12 فئة) | — |

## 2.16 POS Shifts & Receipts — `libs/features/src/pos-system/pos-system.controller.ts` (🟡 غير مستخدم من الـ UI)

Class-level: `JwtAuthGuard, RolesGuard` + `@Roles(MERCHANT)`. Shifts كلها `PlanGuard(pos)`. عدة handlers تختار "الموظف" كأول `MerchantEmployee` للتاجر وليس الموظف المسجّل.

| Method & Path | Body / Query | Response | Errors |
|---|---|---|---|
| `POST /api/v1/merchant/pos/shifts/open` | `OpenShiftDto`: `terminalId?` (UUID)، `openingCash?` (≥0)، `openingNotes?` | 201 `{success, data: PosShift}` | 404 `Employee not found`؛ 409 already open |
| `GET /api/v1/merchant/pos/shifts/current` | — | `{success, data: PosShift | null}` | 404 |
| `POST .../:id/close` | `CloseShiftDto`: `closingCash` (req ≥0)، `closingNotes?` | `{success, data}` | 400 `Shift is not open` |
| `POST .../:id/suspend` / `resume` | `reason?` | `{success, data}` | 400 |
| `POST .../:id/cash/add` / `cash/remove` | `{ amount (≥100), note? }` | `{success, data:{expectedCash}}` | 400 |
| `GET .../:id/summary` | — | `{success, data:{shift, duration, averageTransaction, cashBreakdown}}` | 404 |
| `GET .../:id` / `GET /merchant/pos/shifts` | `status?, startDate?, endDate?, page?, limit?` | `{success, data, pagination:{total,page,limit}}` | — |
| `GET /api/v1/merchant/pos/shifts/reports/daily` | `date?` | `{success, data:{totalShifts,totalSales,totalRefunds,netSales,totalTransactions,byPaymentMethod,byEmployee}}` | unverified: مُعرّف بعد `GET :id` — قابلية الوصول غير مؤكدة |
| `POST /api/v1/merchant/receipts/generate` | `GenerateReceiptDto`: `transactionId`, `transactionType`, `lineItems?`, `headerText?`, `footerText?` | 201 `{success, data: Receipt}` | 404 `Payment not found` |
| `GET /api/v1/merchant/receipts/number/:receiptNumber`، `GET .../:id`، `GET .../:id/print`، `POST .../:id/send` | `SendReceiptDto`: `sendSms?`, `phone?`, `sendEmail?`, `email?` | `{success, data}` | 404؛ 500 SMS |
| `GET /api/v1/merchant/receipts` | `startDate?, endDate?, type?, page?, limit?` (+`PlanGuard`) | `{success, data[], pagination}` | — |

---

# القسم 3: Real-time Updates

## 3.1 الوضع الحالي
- **Backend:** لا يوجد أي WebSocket gateway أو `@Sse` أو socket.io في `apps/` و `libs/` (تم البحث عن `WebSocketGateway|@Sse(|socket.io`). يوجد `PushModule` (`POST /users/me/push-token`) موجّه للموبايل وليس للويب.
- **Frontend:** Polling فقط:

| ما يُحدَّث | الآلية | الفترة | الملف | Endpoint | الحالة |
|---|---|---|---|---|---|
| الإشعارات + العداد (Header) | `setInterval` | 60s | `components/Header.tsx:58` | `GET /notifications?limit=5` + `GET /notifications/unread-count` | ✅ يعمل |
| حالة جلسة الدفع (QR) | `setInterval` | 2s (+ عدّاد 1s) | `pages/POS.tsx:297-298` | `GET /merchant/payments/sessions/:id` | ✅ يعمل |
| حالة جلسة الدفع (هاتف) | `setInterval` | 2s | `pages/POS.tsx:541` | نفسه | ✅ يعمل (لكن الدفع بالهاتف غير مدعوم Backend) |
| شاشة العميل | `setInterval` | 2s | `pages/CustomerDisplay.tsx:54` | نفسه | ⚠️ لا يعمل عملياً — `session` لا يُمرَّر من `POS.tsx:38-43` |
| **رصيد المحفظة** | — | — | `Dashboard.tsx`, `Wallet.tsx` | `GET /merchant/wallet` | ❌ يُجلب عند الـ mount فقط |
| **العمليات الجديدة** | — | — | `Dashboard.tsx`, `Transactions.tsx`, `POSHistory.tsx` | `GET /merchant/transactions` | ❌ يُجلب عند الـ mount فقط |
| مبيعات اليوم | — | — | `Dashboard.tsx` | `GET /merchant/stats/today` | ❌ عند الـ mount فقط (والـ Backend يعمل cache 120s) |

## 3.2 التوصية (اقتراح — غير منفّذ)
| العنصر | الآلية المقترحة الآن | الهدف لاحقاً |
|---|---|---|
| الرصيد | Polling كل 30s على `GET /merchant/wallet` عند ظهور الصفحة (`visibilitychange`)، وإعادة الجلب فوراً بعد أي دفع/استرجاع | WebSocket/SSE event `wallet.balance.updated` (Backend gap) |
| العمليات الجديدة / مبيعات اليوم | Polling كل 30-60s على `GET /merchant/transactions?page=1&limit=5` و `stats/today` (متوافق مع cache 120s) | event `payment.completed` |
| الإشعارات | الإبقاء على 60s | push للويب أو SSE |
| جلسة الدفع | الإبقاء على 2s مع إيقاف عند `expiresAt` | event per session |

---

# القسم 4: الصلاحيات و Plan Gating

## 4.1 الأدوار والصلاحيات المعرّفة في الـ Backend

**`EmployeeRole`** (`libs/database/src/enums/index.ts:439`): `owner, admin, manager, cashier, accountant` (lowercase).
**`EMPLOYEE_PERMISSIONS`** (`libs/features/src/employees/entities/employee-permission.entity.ts:41`): `dashboard.view, payments.accept, payments.refund, payments.view, pos.access, invoices.create, invoices.view, invoices.cancel, bulk.create, bulk.approve, employees.manage, reports.view, reports.export, settings.manage, wallet.withdraw, branches.view, branches.manage`.
**`ROLE_DEFAULT_PERMISSIONS`** (`libs/features/src/employees/employees.service.ts:22`):

| الدور | الصلاحيات الافتراضية |
|---|---|
| owner / admin | الكل (17) |
| manager | `payments.accept, payments.refund, payments.view, invoices.create, invoices.view, invoices.cancel, reports.view, employees.manage` |
| cashier | `payments.accept, payments.view, invoices.view` |
| accountant | `payments.view, invoices.view, reports.view, reports.export` |

## 4.2 مصفوفة الوصول (المقصود vs المُطبّق فعلياً)

> "المقصود" = محسوب من `@RequirePermission` × `ROLE_DEFAULT_PERMISSIONS`. "الفعلي" = ما يحدث الآن بالكود.

| مجموعة الـ Endpoints | Guard/Permission المطلوب | Plan | Owner | Manager (مقصود) | Cashier (مقصود) | Backend الفعلي | Frontend الفعلي |
|---|---|---|---|---|---|---|---|
| `merchant/profile|wallet|transactions*|payments/*|stats/*|pos/devices` | `@Roles(MERCHANT)` | pos (عدا GET profile) | ✅ | ❌ (لا Role للموظف) | ❌ | المالك فقط (PlanGuard بـ `ownerUserId`) | لا gate |
| `merchant/invoices*`, `payment-links` | `invoices.view|create|cancel` | — | ✅ | ✅ | view فقط | المالك فقط* | لا gate |
| `merchant/reminders*` | `invoices.view|create|cancel` | — | ✅ | ✅ | view فقط | المالك فقط* | لا gate |
| `merchant/recurring-invoices*` | **لا شيء** (lookup بـ `ownerUserId`) | — (UI يعاملها Enterprise) | ✅ | — | — | المالك فقط؛ غيره 200 `{success:false}` | `RecurringInvoices.tsx:50` Upgrade modal |
| `merchant/customers*` | `pos.access` | — | ✅ | ❌ (ليست ضمن defaults) | ❌ | المالك فقط* | لا gate |
| `merchant/employees*` | `employees.manage` | **لا يوجد** | ✅ | ✅ | ❌ | المالك فقط* | `Employees.tsx` Upgrade (enterprise) — غير متسق مع الـ Backend |
| `merchant/bulk-transfers*` | `bulk.create|bulk.approve|reports.export` | enterprise | ✅ | ❌ | ❌ | المالك + enterprise | `Payroll.tsx` gate عبر `isEnterprise` (=true دائماً) |
| `merchant/branches*` | `dashboard.view|reports.view|settings.manage` | enterprise | ✅ | جزئي (`reports.view`) | ❌ | المالك + enterprise | `Branches.tsx:94` عبر `isEnterprise` (=true) |
| `merchant/api-keys|webhooks|api-logs` | `settings.manage|reports.view` | enterprise | ✅ | logs فقط | ❌ | المالك + enterprise | **لا gate** |
| `merchant/reports/*` | `reports.view` | — | ✅ | ✅ | ❌ | المالك فقط* | `EmployeeReport/BranchReport` بـ `user.plan==='pos'` |
| `merchant/categories*` | PlanGuard فقط | pos | ✅ | — | — | المالك فقط | لا gate |
| `merchant/pos/shifts*`, `merchant/receipts*` | `@Roles(MERCHANT)` (+ pos للورديات) | pos | ✅ | ❌ | ❌ | المالك فقط | غير مستخدم |
| `merchant/pos/login` | PlanGuard | pos | ✅ (يستدعيه) | — | — | يتطلب JWT المالك؛ لا tokens | `LoginPin.tsx` |

\* **"المالك فقط"**: لأن `PermissionGuard` (`permission.guard.ts:33`) يعتمد على `request.employee` الذي **لا يُعيَّن في أي مكان** بالـ Backend → إن لم يكن المستخدم مالك تاجر يُرفض `403 Merchant account required`. أدوار Manager/Cashier/Accountant **غير قابلة للتطبيق حالياً**.

## 4.3 Plan Gating

| البند | Backend | Frontend |
|---|---|---|
| الخطط | `MerchantPlanType`: `pos` (1) < `enterprise` (2) (`enums/index.ts:366`، `plan.guard.ts:63-66`)؛ `planType = null` → `pos` | `AuthContext.tsx:18,26` `'pos' | 'enterprise'` |
| انتهاء الاشتراك | `planExpiresAt` منتهٍ → 403 (`plan.guard.ts:55`) | لا معالجة |
| ميزات الخطة | `PLAN_FEATURES` في `merchant-plans` (invoices_limit 50 لـ pos، employees/bulk/recurring/branches/api_access لـ enterprise) — **`checkLimit/hasFeature/RequireFeature` بلا أي caller** → الحدود غير مُطبّقة | — |
| عرض/ترقية الاشتراك | **لا controller** في `libs/features/src/merchant-plans/` | `Settings.tsx:612-719` بيانات ثابتة؛ أزرار الترقية معطّلة |
| مصدر الخطة | `GET /merchant/profile` → `data.planType` | `AuthContext.tsx:97,156,208` يقرأ `planType` لكن **default `'enterprise'`** عند غيابه أو فشل الـ profile (`:112,171,222`) |
| مفتاح البوابة | — | **`isEnterprise: true` ثابت** (`AuthContext.tsx:354-355` "TEST MODE") |

## 4.4 فجوات الصلاحيات (ملخص)
1. `request.employee` لا يُعيَّن → RBAC للموظفين معطّل (`permission.guard.ts:33`)؛ و `createdById/approvedById` = `undefined` (`bulk-transfer.controller.ts:60,203`، `employees.controller.ts:50`).
2. `POST /merchant/pos/login` لا يُصدر token للموظف → لا يمكن لموظف العمل بجلسته.
3. `PinGuard` غير مطبّق → `@RequiresPin` شكلي (`libs/auth/src/auth.module.ts:20,43`).
4. `@Throttle` غير مطبّق (لا `ThrottlerGuard` مسجّل) → حدود OTP/PIN change غير مفروضة.
5. Recurring invoices بلا Permission/Plan guard.
6. Employees بلا PlanGuard رغم أن `PLAN_FEATURES.employees = false` لـ pos.
7. FE: `role:'owner'` ثابت (`AuthContext.tsx:143,195,246`)؛ `ProtectedRoute.requiredPermission` غير مستخدم في `App.tsx:75-115`؛ Sidebar لا يفلتر؛ `isEnterprise: true`.
8. FE: مفاتيح صلاحيات غير موجودة بالـ Backend (`employees.service.ts:47-99`): `pos.discount, customers.view, customers.manage, wallet.view, settings.view`.

---

# النواقص والملاحظات الأمنية

## A) Backend Blockers (تُرفع للفريق) — بالأولوية

### A.1 أمنية (أولوية قصوى)
| # | المشكلة | الدليل | الأثر |
|---|---|---|---|
| S1 | **`PinGuard` غير مطبّق** — كل `@RequiresPin` بلا أثر | `libs/auth/src/auth.module.ts:20,43` (provider فقط)؛ `transfers.controller.ts:222`، `payments.controller.ts:159,292,417`، `gateway.controller.ts:191` | تحويلات/مدفوعات/سحوبات بدون تحقق PIN |
| S2 | **RBAC الموظفين غير قابل للتطبيق** — `request.employee` لا يُعيَّن ولا يوجد employee JWT | `permission.guard.ts:33`؛ `employees.controller.ts:191-213` | لا يمكن تقييد Manager/Cashier؛ الموظف يعمل بتوكن المالك في الـ UI |
| S3 | **تسريب `pinCode` hash** في ردود الموظفين | `employees.controller.ts` (raw entity في GET/POST/PUT/suspend/activate) | كشف bcrypt hash لـ PIN |
| S4 | **تسريب رصيد محفظة العميل** للتاجر | `merchant-customers.service.ts:124` `leftJoinAndSelect('p.customerWallet','w')` | كشف `balance/available_balance/held_balance` للعميل |
| S5 | **IDOR في الإيصالات** — لا scoping بالتاجر | `pos-system.controller.ts` (`receipts/generate`, `number/:n`, `:id`, `:id/print`, `:id/send`) | تاجر يقرأ/يرسل إيصالات تاجر آخر |
| S6 | **`GET /pay/:token` (Public)** يُرجع كيان `Merchant` كامل داخل `data.invoice.merchant` | `invoicing.controller.ts:270` + service `relations:['merchant']` | كشف بيانات داخلية للتاجر للعامة |
| S7 | تغيير دور الموظف لا يعيد ضبط الصلاحيات؛ `assignPermissions` يحذف القديمة قبل التحقق؛ `grantedById` = الموظف نفسه | `employees.service.ts:151-170,214-217`؛ `employees.controller.ts:155-156` | تصعيد صلاحيات بعد خفض الدور؛ audit trail خاطئ |
| S8 | `@Throttle` غير مطبّق (لا `ThrottlerGuard`) | `app.module.ts:110-126` | لا rate-limit فعلي على OTP/PIN |
| S9 | Recurring merchant routes بلا Permission/Plan guard | `recurring.controller.ts:223-427` | لا تحكم بالوصول سوى ملكية التاجر |

### A.2 APIs ناقصة
| # | Endpoint/ميزة ناقصة | تحتاجه الصفحة |
|---|---|---|
| M1 | سحب/إيداع من **merchant wallet** (الموجود `user/wallet/*` لمحفظة USER فقط) | `Wallet.tsx:92-162` |
| M2 | قبول دفع **NFC** و **Phone (push-to-customer)** للتاجر — `CreatePaymentRequestDto` لا يقبل `method/customerPhone` | `POS.tsx:347-378,494-659` |
| M3 | `GET /merchant/payment-links` (+ update/toggle) | `PaymentLinks.tsx` |
| M4 | `GET/PATCH /merchant/receipt-settings` | `Settings.tsx:721-826` |
| M5 | Subscription controller (عرض الخطة/الفوترة/الترقية) — `merchant-plans` بلا controller | `Settings.tsx:612-719` |
| M6 | `GET /users/activity` (سجل نشاط التاجر) | `ActivityLog.tsx:108` |
| M7 | تقرير أداء الموظفين | `EmployeeReport.tsx`، `EmployeeDetails.tsx` |
| M8 | التقرير المالي (وتقرير الضرائب) | `Reports.tsx:125-142` |
| M9 | المبيعات حسب الفئة | `MonthlyReport.tsx:96-97` |

### A.3 بيانات ناقصة في الـ Response / Query
| # | الناقص | المكان |
|---|---|---|
| D1 | ربط `Payment` بـ `employeeId` (و `branchId` موجود لكن غير مُعبّأ/مُفلتر) | `Payment` entity؛ `merchant/transactions` |
| D2 | فلاتر `status, type, paymentMethod, search, employeeId, branchId` في `ListTransactionsDto` | `merchant.controller.ts:228` |
| D3 | `customerName/customerPhone` في `GET /merchant/transactions/:id` | `merchant.controller.ts:326` |
| D4 | `refunds/netSales` في `GET /merchant/reports/daily` | `merchant-reports.controller.ts:61` |
| D5 | period/`from,to` في `GET /merchant/branches/:id/stats` | `merchant-branches.controller.ts:84` |
| D6 | `search` في `ListInvoicesQueryDto`؛ sort في `ListCustomersDto` | invoicing / merchant-customers |
| D7 | تطبيق `startDate/endDate/type` في `GET /wallets/:id/transactions` (مُتحقق منها ومُتجاهلة) | `wallets.controller.ts:306-309` |
| D8 | `totalPages` في pagination (recurring, reminders, bulk-transfers, shifts) | متعدد |

### A.4 ميزات بلا تنفيذ خلفي / سلوك خاطئ
| # | المشكلة | الدليل |
|---|---|---|
| F1 | `merchant_api_keys` لا يستخدمها الـ gateway (يتحقق من `Merchant.apiKeyHash`) | `gateway.controller.ts:73-90` |
| F2 | لا dispatcher لـ `MerchantWebhook` | `libs/features/src/merchant-developer` |
| F3 | `logApiRequest` بلا caller → `api-logs` فارغ | `merchant-developer.service.ts:189` |
| F4 | `UserNotificationSettings` لا يقرأها أي sender | `notifications.controller.ts:123,157` |
| F5 | `invoices/:id/send` يغيّر الحالة فقط بلا إرسال فعلي | `invoicing.controller.ts:188` |
| F6 | حدود الخطة (`checkLimit`, `RequireFeature`) غير مستخدمة | `libs/features/src/merchant-plans` |
| F7 | Shifts تختار أول موظف للتاجر وليس الموظف الفعلي؛ `reports/daily` قد يكون غير reachable | `pos-system.controller.ts` |
| F8 | إرجاع أخطاء بـ HTTP 200 `{success:false}` (انظر "حقائق عامة" #5)، و recurring create يرجع `success:true` مع `data.success:false` | متعدد |
| F9 | `merchant-stats.controller.ts` مكرر وميت | `libs/features/src/merchant-stats` |
| F10 | دور `merchant` في JWT لا يُحدّث إلا بعد refresh | `auth.service.ts:70-84` |
| F11 | لا WebSocket/SSE للرصيد/العمليات/الإشعارات | — |

## B) Frontend Fixes — بالأولوية

| # | الإصلاح | الملفات |
|---|---|---|
| 1 | رسم `session.qrCode` كصورة QR؛ تمرير `?session=` لـ `CustomerDisplay` وإزالة demo mode | `POS.tsx:38-43,394`، `CustomerDisplay.tsx:66-84` |
| 2 | مواءمة payload الفواتير المتكررة مع `CreateRecurringDto` (`recipientPhone, autoPay, notifyBeforeDays, dayOfWeek/dayOfMonth`, startDate مستقبلي) وفحص `data.success` المتداخل | `RecurringInvoices.tsx:340-360`، `recurringInvoices.service.ts:149-167` |
| 3 | Plan gating حقيقي: إزالة `isEnterprise: true` و default `'enterprise'`؛ gate لصفحة Developers؛ توحيد `EmployeeReport/BranchReport` مع `isEnterprise` | `AuthContext.tsx:97-116,156-226,354-355`، `Developers.tsx` |
| 4 | RBAC UI: عدم تثبيت `role:'owner'`؛ استخدام `requiredPermission` في `App.tsx` والـ Sidebar؛ مواءمة مفاتيح الصلاحيات مع `EMPLOYEE_PERMISSIONS`؛ ربط `POST /merchant/employees/:id/permissions` | `AuthContext.tsx`، `App.tsx`، `Sidebar.tsx`، `employees.service.ts:47-99`، `EmployeeDetails.tsx:555-607` |
| 5 | Payroll: أزرار Approve/Execute (+ تعديل/حذف مسودة، export endpoint)؛ إزالة status `approved` | `PayrollDetails.tsx:180-188`، `Payroll.tsx:172`، `payroll.service.ts:22` |
| 6 | إيقاف الـ silent fallbacks في الـ services (throw بدل `[]`/أصفار) + error state/toast في الصفحات؛ فحص `success:false` | `dashboard/wallet/transactions/pos/invoices/paymentLinks/recurringInvoices/customers/reports/employees/payroll/branches/developers.service.ts` |
| 7 | `api.ts`: فحص الـ status/`content-type` قبل `response.json()` | `api.ts:157` |
| 8 | إزالة الأرقام/البيانات الوهمية: `*0.8`، `refunds:0`، `/20`، `todaySales:0`، `totalSales=0`، top employee، بيانات الاشتراك، روابط الدفع المخترعة، `TXN-random` | `Reports.tsx:48`، `reports.service.ts:163-165`، `BranchDetails.tsx:387`، `branches.service.ts:166-167`، `Employees.tsx:165-166`، `Settings.tsx:637-701`، `Invoices.tsx:121`، `InvoiceDetails.tsx:129`، `POSSuccess.tsx:26` |
| 9 | مودالات تُغلق عند الفشل | `AddBranchModal.tsx:81-84`، `AddCustomerModal.tsx:54-58` |
| 10 | فلاتر لا تعمل: chips الفرع، فترة العميل، تاريخ مخصص POSHistory، فلاتر refund/transfer، chip `paid` بالتذكيرات | `BranchDetails.tsx:254-263`، `CustomerDetails.tsx:264-275`، `POSHistory.tsx:144`، `transactions.service.ts:76`، `Reminders.tsx:119` |
| 11 | Payment links: إرسال `customerName`، خيارات انتهاء صحيحة، QR فعلي | `paymentLinks.service.ts:158-189`، `PaymentLinks.tsx:299-411` |
| 12 | Webhooks: الاقتصار على `WebhookEventType`؛ زر toggle | `Developers.tsx:886-905`، `developers.service.ts:68-79,204-210` |
| 13 | الحسابات البنكية: تحويل `accountNumberMasked` بعد الإضافة | `wallet.service.ts:312-314` |
| 14 | regex الهاتف في إضافة عميل متوافق مع الـ Backend | `AddCustomerModal.tsx:39` |
| 15 | ربط ما هو جاهز بالـ Backend: Shifts، Receipts، تغيير PIN، قائمة الجلسات/الأجهزة، حذف موظف/فرع/عميل، `notifications/all` | `pos.service.ts:325-404`، `Settings.tsx:457-487` |
| 16 | Pagination حقيقي بدل "أحدث 100" (Invoices, Transactions, WalletHistory, Reminders, Developers logs) | الصفحات المعنية |
| 17 | Polling دوري للرصيد/آخر العمليات (انظر 3.2) | `Dashboard.tsx`، `Wallet.tsx` |
| 18 | ملاحظة أمنية: الـ tokens في `localStorage` (`api.ts:49-84`) معرضة لـ XSS — يُناقش مع الفريق | `api.ts` |

---

# ملحق

## A. العدّ حسب القسم (56 بند من قائمة الفحص)

| القسم | ✅ | ⚠️ | 🟡 | ❌ Backend | ❌ UI | المجموع |
|---|---|---|---|---|---|---|
| الرئيسية | 6 | 1 | 0 | 0 | 0 | 7 |
| POS | 1 | 4 | 0 | 2 | 0 | 7 |
| الفواتير | 2 | 3 | 0 | 0 | 0 | 5 |
| العمليات | 1 | 3 | 0 | 0 | 0 | 4 |
| التقارير | 3 | 2 | 0 | 2 | 0 | 7 |
| المحفظة | 1 | 2 | 0 | 1 | 0 | 4 |
| العملاء | 0 | 3 | 0 | 0 | 0 | 3 |
| الموظفين | 1 | 2 | 0 | 1 | 0 | 4 |
| الرواتب | 1 | 2 | 0 | 0 | 0 | 3 |
| الفروع | 0 | 3 | 0 | 0 | 0 | 3 |
| المطورين | 0 | 2 | 0 | 1 | 0 | 3 |
| الإعدادات | 2 | 1 | 1 | 2 | 0 | 6 |
| **المجموع** | **18** | **28** | **1** | **9** | **0** | **56** |

تصنيف بنود قائمة الفحص: الرئيسية (رصيد، مبيعات، عدد، معلقة ⚠️، رسم، آخر العمليات، إجراءات) • POS (رئيسية ⚠️، NFC ❌، QR ⚠️، هاتف ❌، شاشة العميل ⚠️، استرجاع ✅، سجل ⚠️) • الفواتير (قائمة ⚠️، إنشاء ✅، تفاصيل ✅، متكررة ⚠️، روابط ⚠️) • العمليات (كل ✅، فلترة ⚠️، تفاصيل ⚠️، تصدير ⚠️) • التقارير (مبيعات ✅، يومي ⚠️، شهري ✅، سنوي ✅، موظفين ❌، فروع ⚠️، مالي ❌) • المحفظة (رصيد ✅، سحب ❌، حركات ⚠️، حسابات ⚠️) • العملاء (قائمة ⚠️، تفاصيل ⚠️، تذكيرات ⚠️) • الموظفين (قائمة ⚠️، إضافة ✅، صلاحيات ⚠️، أداء ❌) • الرواتب (تحويلات ⚠️، إنشاء ⚠️، سجل ✅) • الفروع (قائمة ⚠️، إضافة ⚠️، إحصائيات ⚠️) • المطورين (keys ⚠️، webhooks ⚠️، سجل ❌) • الإعدادات (شخصي ✅، متجر ✅، إشعارات ⚠️، أمان 🟡، اشتراك ❌، إيصال ❌).

## B. بنود خارج قائمة الفحص (غير محسوبة)
- ❌ Missing in Backend: `GET /users/activity` (ActivityLog)، المبيعات حسب الفئة.
- ❌ Missing in UI: QR رابط الدفع، مسح QR العميل بالكاميرا.
- 🟡 Backend Exists / UI Not Wired: POS shifts، receipts، POS devices، تقرير الوردية اليومي، Payroll approve/execute/edit/export، حذف موظف/فرع/عميل/مسودة فاتورة، تعديل عميل، webhook toggle/update، تغيير PIN، الجلسات/الأجهزة، `DELETE /notifications/all`، تعديل فاتورة متكررة.
- ✅: Notifications page، Transaction Categories، POS session polling/cancel.

## C. نقاط غير متحقق منها (unverified)
- قابلية الوصول لـ `GET /merchant/pos/shifts/reports/daily` بسبب ترتيب تعريفه بعد `GET :id`.
- عدم عمل مفاتيح API المنشأة من اللوحة (استنتاج من الكود — لم يُختبر runtime).
- سلوك الـ timezone للخادم في حدود الأيام بالتقارير (`from/to` بـ UTC vs `daily` بالتوقيت المحلي).
- حالة الخطأ لـ `:id` غير UUID في routes بلا `ParseUUIDPipe` (على الأغلب 500).
