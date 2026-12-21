let lang = localStorage.slhLang || "en";
const dict = Object.fromEntries(
  `dashboard|Dashboard|Обзор|Шолу
manageTasks|Delete tasks|Удалить задания|Тапсырмаларды жою
markVisible|Select visible|Выбрать видимые|Көрінетіндерін таңдау
clearMarks|Clear selection|Снять выделение|Таңдауды алып тастау
removeMarked|Delete selected|Удалить выбранные|Таңдалғандарды жою
removeEvery|Delete all tasks|Удалить все задания|Барлық тапсырманы жою
markTask|Select for deletion|Выбрать для удаления|Жою үшін таңдау
everyWarning|All courses and dates, including hidden tasks.|Все предметы и даты, включая скрытые фильтрами задания.|Барлық пәндер мен күндер, соның ішінде сүзгі жасырған тапсырмалар.
removeWarning|Tasks are deleted only from the planner. Imported items stay excluded until you restore sync. Manual tasks and local edits cannot be recovered.|Задания удаляются только из планировщика. Импортированные задания исключены до восстановления синхронизации. Ручные задания и локальные правки не восстановятся.|Тапсырмалар тек жоспарлағыштан жойылады. Импортталған тапсырмалар синхрондау қалпына келтірілгенше қосылмайды. Жергілікті өзгерістер қалпына келмейді.
tasks|Tasks|Задания|Тапсырмалар
lessons|Schedule|Расписание|Кесте
courses|Courses|Предметы|Пәндер
materials|Materials|Материалы|Материалдар
grades|Grades|Оценки|Бағалар
users|Admin panel|Админ-панель|Басқару тақтасы
profile|Profile|Профиль|Профиль
student|Student|Студент|Студент
parent|Parent|Родитель|Ата-ана
family|Parents|Родители|Ата-аналар
grant|Grant access|Открыть доступ|Рұқсат беру
revoke|Revoke access|Отозвать доступ|Рұқсатты қайтару
readOnly|Read-only access|Только просмотр|Тек көру
shareInfo|Enter a registered parent’s username to share course names, task titles, deadlines, completion status and grades. Notes, links and your timetable stay private.|По логину родителя можно открыть ему названия предметов и заданий, сроки, статус выполнения и оценки. Заметки, ссылки и расписание останутся личными.|Ата-ананың логинін енгізсеңіз, ол пән және тапсырма атауларын, мерзімін, орындалуын және бағаларды көре алады. Жазбалар, сілтемелер мен кесте құпия қалады.
noAccess|No student has granted access yet. Give your username to the student and refresh this page after they add you.|Пока нет доступа. Дай студенту свой логин и обнови страницу после того, как он добавит тебя.|Рұқсат жоқ. Студентке логиніңізді беріңіз. Ол рұқсат берген соң бетті жаңартыңыз.
missingParent|No parent account has this username.|Родитель с таким логином не найден.|Бұл логинмен ата-ана табылмады.
refresh|Refresh|Обновить|Жаңарту
firstCourse|Add a course first|Сначала добавь предмет|Алдымен пәнді қосыңыз
stopShare|Revoke this parent’s access?|Отозвать доступ у этого родителя?|Бұл ата-ананың рұқсатын қайтару керек пе?
account|Accounts|Аккаунты|Тіркелгілер
admin|Administrator|Администратор|Әкімші
role|Role|Роль|Рөл
name|Full name|Имя и фамилия|Аты-жөні
login|Username|Логин|Логин
password|Password|Пароль|Құпиясөз
signin|Sign in|Войти|Кіру
register|Create account|Создать аккаунт|Тіркелу
microsoftContinue|Continue with Microsoft|Продолжить с Microsoft|Microsoft арқылы жалғастыру
universityAccount|Use your university Microsoft account.|Используйте университетский аккаунт Microsoft.|Университеттік Microsoft тіркелгісін пайдаланыңыз.
registerParent|Register as a parent|Регистрация как родитель|Ата-ана ретінде тіркелу
registerAdmin|Register as an administrator|Регистрация как администратор|Әкімші ретінде тіркелу
localSignIn|Parent or administrator sign in|Вход для родителей и администраторов|Ата-ана немесе әкімші ретінде кіру
authBack|← Back|← Назад|← Артқа
firstName|First name|Имя|Аты
surname|Surname|Фамилия|Тегі
adminSetupCode|Administrator setup code|Код настройки администратора|Әкімшіні баптау коды
adminSetupHint|The one-time code is printed in the server terminal on startup. Existing administrators can create additional administrator accounts.|Одноразовый код выводится в терминале при запуске сервера. Дополнительные аккаунты может создать действующий администратор.|Бір реттік код сервер іске қосылғанда терминалда көрсетіледі. Қосымша әкімшілерді бар әкімші тіркей алады.
adminSetupInvalid|Incorrect administrator setup code.|Неверный код настройки администратора.|Әкімшіні баптау коды қате.
adminAlreadyConfigured|An administrator is already configured. Sign in or ask the current administrator to create an account.|Администратор уже зарегистрирован. Войдите или попросите действующего администратора создать аккаунт.|Әкімші тіркелген. Кіріңіз немесе әкімшіден жаңа тіркелгі сұраңыз.
microsoftRequired|Students must sign in with Microsoft.|Студенты входят через Microsoft.|Студенттер Microsoft арқылы кіреді.
loginTaken|This username is already taken.|Этот логин уже занят.|Бұл логин бос емес.
demoLoginDisabled|Demo sign-in is disabled. Create a personal account.|Вход в демо-аккаунт отключён. Создайте личный аккаунт.|Демо тіркелгіге кіру өшірулі. Жеке тіркелгі жасаңыз.
logout|Sign out|Выйти|Шығу
demo|Demo accounts|Демо-аккаунты|Демо тіркелгілер
hint|Select a role to fill the form|Выбери роль для автозаполнения|Форманы толтыру үшін рөлді таңдаңыз
welcome|Welcome|Привет|Сәлем
search|Search tasks, courses and materials|Поиск заданий, предметов и материалов|Тапсырмалар, пәндер мен материалдарды іздеу
results|Search results|Результаты поиска|Іздеу нәтижелері
pending|Pending tasks|Осталось заданий|Қалған тапсырмалар
work|Remaining workload|Нагрузка|Қалған уақыт
progress|Completed|Выполнено|Орындалды
upcoming|Upcoming tasks|Ближайшие задания|Жақын тапсырмалар
next|Next class|Следующее занятие|Келесі сабақ
due|Due today or overdue|На сегодня или просрочено|Бүгінгі және мерзімі өткен тапсырмалар
upcomingStatus|Upcoming|Предстоящие|Алдағы
past|Past due|Просроченные|Мерзімі өткен
completed|Completed|Выполненные|Орындалған
noDate|No deadline shown|Срок не указан|Мерзімі көрсетілмеген
allCourses|All courses|Все предметы|Барлық пәндер
all|All tasks|Все задания|Барлық тапсырмалар
today|Today|Сегодня|Бүгін
tomorrow|Tomorrow|Завтра|Ертең
two|In 2 days|Через 2 дня|2 күннен кейін
later|Later|Позже|Кейін
overdue|Overdue|Просрочено|Мерзімі өтті
add|Add|Добавить|Қосу
edit|Edit|Изменить|Өзгерту
delete|Delete|Удалить|Жою
confirm|Delete this entry?|Удалить эту запись?|Бұл жазбаны жою керек пе?
cancel|Cancel|Отмена|Бас тарту
save|Save|Сохранить|Сақтау
empty|No entries|Записей нет|Жазба жоқ
deadline|Deadline|Дедлайн|Мерзімі
minutes|Estimated minutes|Время в минутах|Уақыт (минут)
min|min|мин|мин
difficulty|Difficulty|Сложность|Күрделілік
easy|Easy|Легко|Оңай
medium|Medium|Средне|Орташа
hard|Hard|Сложно|Қиын
title|Title|Название|Атауы
course|Course|Предмет|Пән
credits|Credits|Кредиты|Кредиттер
score|Score (0–100)|Балл (0–100)|Ұпай (0–100)
description|Description|Описание|Сипаттама
teams|Teams link|Ссылка Teams|Teams сілтемесі
lectures|Lectures|Лекции|Дәрістер
videos|Videos|Видео|Бейнелер
byTask|Assignment topic|По теме задания|Тапсырма тақырыбы бойынша
byCourse|Course overview|По предмету|Пән бойынша
studySearch|Study resources|Материалы по заданию|Тапсырмаға арналған материалдар
googleFind|Search Google|Найти в Google|Google арқылы іздеу
ytInline|Find videos|Найти видео|Бейне іздеу
ytSearch|Search YouTube|Найти на YouTube|YouTube желісінен іздеу
ytOpen|Open|Открыть|Ашу
ytFind|Search|Искать|Іздеу
ytTopic|Enter the assignment topic|Введи тему задания|Тапсырма тақырыбын енгіз
ytHint|Edit the topic or choose where to search.|Уточни тему или выбери, где искать.|Тақырыпты нақтыла немесе қайдан іздейтініңді таңда.
ytMissing|The task has no clear topic. Add a few keywords.|Из названия неясна тема. Впиши пару ключевых слов.|Тақырып белгісіз. Бірнеше сөз енгіз.
ytLoading|Searching YouTube…|Ищу на YouTube…|YouTube сайтынан іздеудемін…
ytNone|No close new matches. Try more specific keywords.|Новых точных совпадений нет. Уточни тему.|Сәйкес жаңа бейне табылмады. Тақырыпты нақтыла.
ytFail|Search unavailable. Use the YouTube link above.|Поиск недоступен. Открой ссылку на YouTube выше.|Іздеу қолжетімсіз. Жоғарыдағы YouTube сілтемесін аш.
ytEmpty|No matching video yet. Search by assignment and course above.|В подборке нет совпадений. Поиск выше учитывает задание и предмет.|Сәйкес бейне табылмады. Жоғарыдағы іздеуді қолданыңыз.
links|One link per line, Title ｜ URL (use the vertical bar)|По одной ссылке на строку, Название ｜ URL (вертикальная черта)|Әр жолға бір сілтеме, Атауы ｜ URL (тік сызық)
url|Link|Ссылка|Сілтеме
starts|Start|Начало|Басталуы
ends|End|Конец|Аяқталуы
weekday|Day|День|Күн
room|Room|Аудитория|Аудитория
private|Personal|Личное|Жеке
weekly|Classes repeat every week|Занятия повторяются каждую неделю|Сабақтар апта сайын қайталанады
gpa|Credit-weighted GPA|GPA с учётом кредитов|Кредит бойынша орташа GPA
scale|Demo scale, minimum score → points|Демошкала, минимум баллов → оценка|Үлгілік шкала, ең аз ұпай → баға
timeError|End must be after start|Конец должен быть позже начала|Аяқталуы басталуынан кейін болуы керек
invalid|Check the fields and links|Проверь поля и ссылки|Өрістер мен сілтемелерді тексеріңіз
conflict|Duplicate or linked record. Check dependencies.|Дубликат или есть связанные записи. Проверь зависимости.|Қайталанған немесе байланысты жазба. Байланыстарды тексеріңіз.
credentials|Check credentials. Login 3–80 (a–z, 0–9, _ . @ -), password 8–128.|Проверь данные. Логин 3–80 (a–z, 0–9, _ . @ -), пароль 8–128.|Деректерді тексеріңіз. Логин 3–80 (a–z, 0–9, _ . @ -), құпиясөз 8–128.
denied|Access denied|Нет доступа|Қолжетімсіз
network|Server unavailable|Сервер недоступен|Сервер қолжетімсіз
optional|Optional|Необязательно|Міндетті емес
calendar|Calendar|Календарь|Күнтізбе
view|View all|Посмотреть все|Барлығын көру
sort|Sort by|Сортировка|Сұрыптау
sync|Import from Teams|Загрузить из Teams|Teams-тен жүктеу
chooseSource|Select teams to add as courses. Then choose events or tasks to import.|Выбери команды для добавления в предметы. Затем импортируй события или задачи.|Пән ретінде қосылатын топтарды таңдаңыз. Содан кейін оқиғаларды немесе тапсырмаларды импорттаңыз.
teamsHint|Select only your courses.|Отметь только учебные команды.|Тек оқу топтарын таңдаңыз.
eventHint|Last 7 and next 60 days. Check each deadline. The suggested time is the event start or 23:59 for all-day events.|За 7 прошлых и 60 следующих дней. Проверь сроки. Подставлено начало события или 23:59 для событий на весь день.|Өткен 7 және алдағы 60 күн. Мерзімді тексеріңіз. Оқиғаның басталуы немесе толық күн үшін 23:59 көрсетілген.
todoHint|Choose open tasks and check their deadlines.|Выбери незавершённые задачи и проверь сроки.|Аяқталмаған тапсырмаларды таңдап, мерзімін тексеріңіз.
parentWarning|Linked parents can see imported task titles and deadlines.|Подключённые родители увидят названия и сроки импортированных задач.|Рұқсаты бар ата-аналар тапсырма атаулары мен мерзімдерін көреді.
pickRows|Select items and set a course and deadline for each task.|Выбери записи и укажи предмет и срок для каждой задачи.|Жазбаларды таңдаңыз және әр тапсырмаға пән мен мерзім енгізіңіз.
importChosen|Import selected|Загрузить выбранное|Таңдалғандарды жүктеу
consent|Microsoft did not grant access. Check your university policy.|Microsoft не предоставил доступ. Проверь разрешения вуза.|Microsoft рұқсат бермеді. Университет рұқсаттарын тексеріңіз.
expired|Preview expired. Reopen the source.|Время выбора истекло. Открой источник ещё раз.|Уақыт аяқталды. Дереккөзді қайта ашыңыз.
more|Education API|Учебный API|Білім беру API
needAdmin|Direct assignment import requires university administrator approval.|Для прямого импорта заданий нужно одобрение администратора вуза.|Тапсырмаларды тікелей импорттау үшін университет әкімшісінің рұқсаты қажет.
visible|Live tab sync|Синхронизация с вкладкой Teams|Teams қойындысымен синхрондау
visibleHelp|Load the extension folder in Chrome. Open Upcoming assignments in Teams, check the list in the extension and start sync. Keep both tabs open.|Установи папку extension в Chrome. Открой предстоящие задания в Teams, проверь список в расширении и включи синхронизацию. Оставь обе вкладки открытыми.|Chrome браузеріне extension қалтасын жүктеңіз. Teams ішіндегі алдағы тапсырмаларды ашып, тізімді тексеріңіз және синхрондауды қосыңыз. Екі қойындыны да ашық қалдырыңыз.
trySample|Try sample data|Загрузить пример|Мысалды жүктеу
sourceDemo|Sample|Пример|Мысал
syncHint|Import courses, assignments, deadlines and resource links. Updates stay in your planner.|Загрузи предметы, задания, сроки и ссылки на материалы. Изменения сохраняются только в планировщике.|Пәндер, тапсырмалар, мерзімдер мен сілтемелерді жүктеңіз. Өзгерістер тек жоспарлағышта сақталады.
msError|Microsoft import failed. Check access and try again.|Не удалось загрузить данные. Проверь доступ Microsoft.|Microsoft деректерін жүктеу мүмкін болмады. Рұқсатты тексеріңіз.
privateAccount|Create a personal student account first. Use sample data for the demo login.|Для импорта создай свой аккаунт студента. В демоаккаунте используй пример.|Импорт үшін жеке студент тіркелгісін жасаңыз. Демо тіркелгіде мысалды қолданыңыз.
localhostOnly|Open http://localhost:8000 and sign in again.|Открой http://localhost:8000 и войди снова.|http://localhost:8000 мекенжайына қайта кіріңіз.
config|Set your Microsoft application ID in client-id.txt. See TEAMS.md.|Укажи ID приложения Microsoft в client-id.txt. Инструкция в TEAMS.md.|Microsoft қолданба ID мәнін client-id.txt файлына енгізіңіз. TEAMS.md файлын қараңыз.
skipped|Skipped items|Пропущено|Өткізілді
sampleHint|Sample data only. No Microsoft connection.|Только тестовые данные, без подключения к Microsoft.|Тек мысал деректері. Microsoft желісіне қосылмайды.
status|Status|Статус|Күйі
demoMode|Offline demonstration · sample data only|Офлайн-демонстрация · только тестовые данные|Офлайн көрсетілім · тек сынақ деректері
demoOnly|Real Microsoft sync is disabled in the offline demonstration.|В офлайн-демонстрации реальная синхронизация Microsoft отключена.|Офлайн көрсетілімде Microsoft синхрондауы өшірулі.
semesterStart|Semester start|Начало семестра|Семестр басталуы
adminSearch|Search users|Поиск пользователей|Пайдаланушыларды іздеу
adminAll|All|Все|Барлығы
adminActive|Active|Активен|Белсенді
accountBlocked|Blocked|Заблокирован|Бұғатталған
adminImported|Imported assignments|Импорт заданий|Импортталған тапсырмалар
auditLog|Activity log|Журнал действий|Әрекеттер журналы
audit_create|Created account|Создан аккаунт|Тіркелгі жасалды
audit_update|Updated account|Изменён аккаунт|Тіркелгі өзгертілді
audit_delete|Deleted account|Удалён аккаунт|Тіркелгі жойылды
audit_block|Blocked account|Заблокирован аккаунт|Тіркелгі бұғатталды
audit_unblock|Unblocked account|Разблокирован аккаунт|Тіркелгі ашылды
block|Block|Заблокировать|Бұғаттау
unblock|Unblock|Разблокировать|Бұғаттан шығару
resetTeams|Reset to Teams data|Восстановить данные Teams|Teams деректерін қалпына келтіру
excludedItems|Excluded from import|Исключено из импорта|Импорттан шығарылған
restoreImport|Allow re-import from Teams|Разрешить повторный импорт Teams|Teams импортын қайта қосу
parentSearch|Search assignments or courses|Поиск заданий или предметов|Тапсырмаларды немесе пәндерді іздеу
parentConnect|Connect a student|Подключить студента|Студентті қосу
parentNoCourse|Without course|Без предмета|Пәнсіз
parentAllCourses|All courses|Все предметы|Барлық пәндер
parentAwaiting|Awaiting grade|Ожидают оценки|Баға күтілуде
parentGradeHint|Totals include returned points only. Missing grades are not counted as zero.|Сумма включает только возвращённые баллы. Отсутствующие оценки не считаются нулём.|Жиынтыққа тек қойылған балдар кіреді. Қойылмаған бағалар нөл болып саналмайды.
parentNoGrades|No returned grades yet.|Пока нет возвращённых баллов.|Әзірге қойылған балдар жоқ.
parentDeadlines|Upcoming and overdue deadlines|Ближайшие и просроченные дедлайны|Алдағы және мерзімі өткен тапсырмалар
plan|Your classes, deadlines and progress in one place.|Расписание, дедлайны и прогресс в одном месте.|Сабақтар, мерзімдер мен үлгерім бір жерде.`
    .split("\n")
    .map((line) => {
      let [key, ...labels] = line.split("|");
      return [key, labels];
    }),
);
const t = (k) =>
  dict[k]?.[["en", "ru", "kk"].indexOf(lang)]?.replace("｜", "|") || k;
