# Архитектура фронтенда и карта Figma

Срез от 01.12.2026. Через Figma MCP прочитаны деревья всех семи страниц. Всего в метаданных 9 190 узлов типа `frame`, включая вложенные контейнеры, состояния, варианты и справочные доски. Ниже приведены верхнеуровневые секции и фреймы, а точные фреймы отдельных сценариев и статусы решений описаны в [handoff v2](../../context/design/DESIGN_HANDOFF.md). Сверка выполнена по метаданным и handoff. Внешний вид, экспорт и поведение связей прототипа требуют отдельной проверки.

| Страница | Фреймы в дереве | Роль |
|---|---:|---|
| [00 — СТАРТ · передача в разработку](https://www.figma.com/design/fqzxBUJ4skvFduQAxV2yQt?node-id=81-14) | 19 | Навигация по передаче |
| [01 — ПРОТОТИП · экраны и сценарии](https://www.figma.com/design/fqzxBUJ4skvFduQAxV2yQt?node-id=339-16270) | 8799 | Восемь зон продукта, состояния и QA |
| [02 — ГЛАВНАЯ · макеты и компоненты](https://www.figma.com/design/fqzxBUJ4skvFduQAxV2yQt?node-id=201-909) | 300 | Композиция главной, варианты и мастера |
| [03 — ДИЗАЙН-СИСТЕМА · токены и ассеты](https://www.figma.com/design/fqzxBUJ4skvFduQAxV2yQt?node-id=81-19) | 4 | Токены, шрифты, фон сети и ассеты |
| [04 — СПЕЦИФИКАЦИЯ · правила и API](https://www.figma.com/design/fqzxBUJ4skvFduQAxV2yQt?node-id=81-22) | 47 | Продуктовые решения и ссылки на контракт |
| [90 — ИСТОРИЯ · решения и архив](https://www.figma.com/design/fqzxBUJ4skvFduQAxV2yQt?node-id=532-2) | 11 | История решений |
| [91 — ЭКСПЕРИМЕНТЫ · не в реализации](https://www.figma.com/design/fqzxBUJ4skvFduQAxV2yQt?node-id=751-14489) | 10 | Эксперименты |

## Файлы в черновике

```text
src/
  main.tsx
  app/
    App.tsx                  # дерево маршрутов
    Workspace.tsx            # телефон и внешняя рабочая область
    PhoneLayout.tsx          # шапка, прокрутка и навигация внутри телефона
    workspace.css
  api/                       # HTTP и типы из OpenAPI
  features/
    auth/                    # LoginPage, Session
    sync/                    # SyncPage, useEngine
    home/                    # HomePage
    subscriptions/           # SeriesCard
    calendar/                # CalendarPage, MonthGrid, cache
  shared/
    ui/ErrorNotice.tsx
    lib/format.ts
  theme/theme.ts
  assets/
```

`App.tsx` соединяет маршруты с телефонным каркасом. `Workspace` задаёт границы области, внутри которой будет размещаться контейнер для панелей Mantine. Экраны и относящиеся к ним запросы живут в `features/`, общий HTTP-контракт — в `api/`. UI без продуктовых правил используется из `shared/`, токены и режим оформления — из `theme/`.

## Маршруты и зоны макета

| Зона прототипа | Маршрут и файлы | Граница ответственности |
|---|---|---|
| [01 · Вход и первый запуск](https://www.figma.com/design/fqzxBUJ4skvFduQAxV2yQt?node-id=1041-118308) | `/login` → `/sync`, `auth/` и `sync/` | Сессия, импорт, связанный анализ, первая публикация и повтор этапа. Сеть, щит и эффекты принадлежат оформлению входа. На повторном открытии `sync/` поставляет статус для главной. |
| [02 · Главная и фоновое обновление](https://www.figma.com/design/fqzxBUJ4skvFduQAxV2yQt?node-id=1041-118312) | `/`, `home/` | Шапка, финансовая сводка, мини-календарь, переход к находкам. Свежесть витрины и состояние фоновой задачи отображаются независимо. |
| [03 · Подписки](https://www.figma.com/design/fqzxBUJ4skvFduQAxV2yQt?node-id=1041-118316) | `/subscriptions`, `subscriptions/` | Список, хронология, вкладка и сортировка. Существующая карточка остаётся в этом модуле на этапе черновика. |
| [04 · Детали и управление](https://www.figma.com/design/fqzxBUJ4skvFduQAxV2yQt?node-id=1041-118320) | `/series/:seriesId`, планируемый `series/` | Одна страница на UUID для подписки, находки и архива. Вариант выбирается по серверным `decision` и `status`, доступные панели — по `allowed_actions`. История, тарифы, управление и ручной прогноз принадлежат этому модулю. |
| [05 · Календарь и офлайн](https://www.figma.com/design/fqzxBUJ4skvFduQAxV2yQt?node-id=1041-118324) | `/calendar`, `calendar/` | Месяц, выбранный день и фокус в URL. Офлайн — состояние того же маршрута с одним сохранённым месяцем. Общую модель событий можно использовать в мини-календаре. |
| [06 · Находки](https://www.figma.com/design/fqzxBUJ4skvFduQAxV2yQt?node-id=1041-118328) | `/findings`, планируемый `findings/` | Список ожидающих решения, вероятные, неоднозначные и ранние находки. Основания и история открываются в общих деталях серии. |
| [07 · Архив](https://www.figma.com/design/fqzxBUJ4skvFduQAxV2yQt?node-id=1041-118332) | `/archive?view=hidden`, планируемый `archive/` | Два вида архивного списка и переход в общие детали с сохранением контекста возврата. |
| [08 · Настройки и оформление](https://www.figma.com/design/fqzxBUJ4skvFduQAxV2yQt?node-id=1041-118336) | `/settings`, `/settings/appearance`, планируемый `settings/` | Настройки сканирования из API, ручная проверка и локальные предпочтения оформления. Превью использует текущие токены и общие примитивы. |

Сейчас зарегистрированы маршруты `/login`, `/sync`, `/` и `/calendar`. Остальные строки описывают места будущих экранов. Для первого запуска предусмотрен полноэкранный сценарий, для четырёх основных разделов — общий каркас с вкладками, для деталей, архива и настроек — возврат по контексту. Панели и временные состояния остаются внутри активного маршрута. Четыре темы используют одни компоненты, Standard и Lite используют один поток данных.

## Индекс секций и досок

### [00 — СТАРТ · передача в разработку](https://www.figma.com/design/fqzxBUJ4skvFduQAxV2yQt?node-id=81-14)

- [СТАРТ · Т-Подписки](https://www.figma.com/design/fqzxBUJ4skvFduQAxV2yQt?node-id=146-574)

### [01 — ПРОТОТИП · экраны и сценарии](https://www.figma.com/design/fqzxBUJ4skvFduQAxV2yQt?node-id=339-16270)

- [01 · Вход, первый запуск и Motion / Результаты, ошибки и сохранённый календарь](https://www.figma.com/design/fqzxBUJ4skvFduQAxV2yQt?node-id=340-928)
- [01 · Вход, первый запуск и Motion / Карты запуска · фирменная тёмная](https://www.figma.com/design/fqzxBUJ4skvFduQAxV2yQt?node-id=346-2434)
- [01 · Вход, первый запуск и Motion / Вход v06 · утверждённая геометрия](https://www.figma.com/design/fqzxBUJ4skvFduQAxV2yQt?node-id=521-19572)
- [01 · Вход, первый запуск и Motion / Motion v06 · первый запуск и референсы](https://www.figma.com/design/fqzxBUJ4skvFduQAxV2yQt?node-id=546-1616)
- [01 · Вход, первый запуск и Motion / Основной цикл · фирменная светлая](https://www.figma.com/design/fqzxBUJ4skvFduQAxV2yQt?node-id=637-4766)
- [01 · Вход, первый запуск и Motion / Основной цикл · классическая тёмная](https://www.figma.com/design/fqzxBUJ4skvFduQAxV2yQt?node-id=642-5490)
- [01 · Вход, первый запуск и Motion / Основной цикл · классическая светлая](https://www.figma.com/design/fqzxBUJ4skvFduQAxV2yQt?node-id=650-6214)
- [01 · Вход, первый запуск и Motion / Альтернативные сценарии · фирменная светлая](https://www.figma.com/design/fqzxBUJ4skvFduQAxV2yQt?node-id=652-6938)
- [01 · Вход, первый запуск и Motion / Альтернативные сценарии · классическая тёмная](https://www.figma.com/design/fqzxBUJ4skvFduQAxV2yQt?node-id=653-9697)
- [01 · Вход, первый запуск и Motion / Альтернативные сценарии · классическая светлая](https://www.figma.com/design/fqzxBUJ4skvFduQAxV2yQt?node-id=654-12456)
- [02 · Главная и фоновое обновление / Первый вход · Standard](https://www.figma.com/design/fqzxBUJ4skvFduQAxV2yQt?node-id=849-16697)
- [02 · Главная и фоновое обновление / Первый вход · Lite](https://www.figma.com/design/fqzxBUJ4skvFduQAxV2yQt?node-id=855-39976)
- [03 · Подписки / Фирменная тёмная · Standard](https://www.figma.com/design/fqzxBUJ4skvFduQAxV2yQt?node-id=863-18001)
- [03 · Подписки / Фирменная тёмная · Lite](https://www.figma.com/design/fqzxBUJ4skvFduQAxV2yQt?node-id=863-18002)
- [03 · Подписки / Фирменная тёмная · компоненты](https://www.figma.com/design/fqzxBUJ4skvFduQAxV2yQt?node-id=863-18003)
- [03 · Подписки / Фирменная светлая · Standard](https://www.figma.com/design/fqzxBUJ4skvFduQAxV2yQt?node-id=863-18060)
- [03 · Подписки / Фирменная светлая · Lite](https://www.figma.com/design/fqzxBUJ4skvFduQAxV2yQt?node-id=863-18061)
- [03 · Подписки / Фирменная светлая · компоненты](https://www.figma.com/design/fqzxBUJ4skvFduQAxV2yQt?node-id=863-18062)
- [03 · Подписки / Классическая тёмная · Standard](https://www.figma.com/design/fqzxBUJ4skvFduQAxV2yQt?node-id=863-18119)
- [03 · Подписки / Классическая тёмная · Lite](https://www.figma.com/design/fqzxBUJ4skvFduQAxV2yQt?node-id=863-18120)
- [03 · Подписки / Классическая тёмная · компоненты](https://www.figma.com/design/fqzxBUJ4skvFduQAxV2yQt?node-id=863-18121)
- [03 · Подписки / Классическая светлая · Standard](https://www.figma.com/design/fqzxBUJ4skvFduQAxV2yQt?node-id=863-18178)
- [03 · Подписки / Классическая светлая · Lite](https://www.figma.com/design/fqzxBUJ4skvFduQAxV2yQt?node-id=863-18179)
- [03 · Подписки / Классическая светлая · компоненты](https://www.figma.com/design/fqzxBUJ4skvFduQAxV2yQt?node-id=863-18180)
- [02 · Главная и фоновое обновление / Главная · Lite · основной и пустой список](https://www.figma.com/design/fqzxBUJ4skvFduQAxV2yQt?node-id=868-25673)
- [04 · Детали подписок и управление / Основные экраны](https://www.figma.com/design/fqzxBUJ4skvFduQAxV2yQt?node-id=869-27017)
- [04 · Детали подписок и управление / Компоненты · кольцо и тарифы](https://www.figma.com/design/fqzxBUJ4skvFduQAxV2yQt?node-id=876-26833)
- [04 · Детали подписок и управление / Компоненты · история](https://www.figma.com/design/fqzxBUJ4skvFduQAxV2yQt?node-id=877-27257)
- [04 · Детали подписок и управление / Все состояния](https://www.figma.com/design/fqzxBUJ4skvFduQAxV2yQt?node-id=880-28241)
- [04 · Детали подписок и управление / Нижние панели и ошибки](https://www.figma.com/design/fqzxBUJ4skvFduQAxV2yQt?node-id=882-38625)
- [04 · Детали подписок и управление / Точные Motion-референсы · 450 мс](https://www.figma.com/design/fqzxBUJ4skvFduQAxV2yQt?node-id=888-41409)
- [04 · Детали подписок и управление / Загрузка, ошибки и доступность](https://www.figma.com/design/fqzxBUJ4skvFduQAxV2yQt?node-id=889-41417)
- [04 · Детали подписок и управление / Контракт · заметки](https://www.figma.com/design/fqzxBUJ4skvFduQAxV2yQt?node-id=889-41666)
- [07 · Архив / Скрытые и отклонённые · все состояния](https://www.figma.com/design/fqzxBUJ4skvFduQAxV2yQt?node-id=897-42553)
- [07 · Архив / Карточки и вкладки · компоненты](https://www.figma.com/design/fqzxBUJ4skvFduQAxV2yQt?node-id=897-43066)
- [07 · Архив / Детали карточек](https://www.figma.com/design/fqzxBUJ4skvFduQAxV2yQt?node-id=902-43969)
- [07 · Архив / Управление карточками и ответы](https://www.figma.com/design/fqzxBUJ4skvFduQAxV2yQt?node-id=902-43970)
- [07 · Архив / Детали · компоненты](https://www.figma.com/design/fqzxBUJ4skvFduQAxV2yQt?node-id=902-43971)
- [05 · Календарь и офлайн / Основные экраны](https://www.figma.com/design/fqzxBUJ4skvFduQAxV2yQt?node-id=910-49609)
- [05 · Календарь и офлайн / Компоненты · события и навигация](https://www.figma.com/design/fqzxBUJ4skvFduQAxV2yQt?node-id=910-49610)
- [05 · Календарь и офлайн / Состояния, ошибки и офлайн](https://www.figma.com/design/fqzxBUJ4skvFduQAxV2yQt?node-id=910-49611)
- [05 · Календарь и офлайн / Интерактивные месяцы](https://www.figma.com/design/fqzxBUJ4skvFduQAxV2yQt?node-id=910-49612)
- [05 · Календарь и офлайн / Компоненты · особые состояния](https://www.figma.com/design/fqzxBUJ4skvFduQAxV2yQt?node-id=914-58277)
- [05 · Календарь и офлайн / Детали событий · демо](https://www.figma.com/design/fqzxBUJ4skvFduQAxV2yQt?node-id=919-71524)
- [05 · Календарь и офлайн / Компоненты · детали событий](https://www.figma.com/design/fqzxBUJ4skvFduQAxV2yQt?node-id=919-71525)
- [06 · Находки / Основные экраны](https://www.figma.com/design/fqzxBUJ4skvFduQAxV2yQt?node-id=923-75596)
- [06 · Находки / Детали · вероятная, неоднозначная, ранняя](https://www.figma.com/design/fqzxBUJ4skvFduQAxV2yQt?node-id=923-75597)
- [06 · Находки / Компоненты · рентген и отпечаток](https://www.figma.com/design/fqzxBUJ4skvFduQAxV2yQt?node-id=923-75598)
- [06 · Находки / Действия, загрузка, ошибки и результаты](https://www.figma.com/design/fqzxBUJ4skvFduQAxV2yQt?node-id=923-75599)
- [08 · Настройки и оформление / Пять режимов · основные экраны](https://www.figma.com/design/fqzxBUJ4skvFduQAxV2yQt?node-id=936-82448)
- [08 · Настройки и оформление / Оформление · живое превью](https://www.figma.com/design/fqzxBUJ4skvFduQAxV2yQt?node-id=936-82449)
- [08 · Настройки и оформление / Компоненты](https://www.figma.com/design/fqzxBUJ4skvFduQAxV2yQt?node-id=936-82450)
- [08 · Настройки и оформление / Состояния и действия](https://www.figma.com/design/fqzxBUJ4skvFduQAxV2yQt?node-id=936-82451)
- [08 · Настройки и оформление / Выбор периодичности](https://www.figma.com/design/fqzxBUJ4skvFduQAxV2yQt?node-id=937-86708)
- [08 · Настройки и оформление / Сохранение на месте](https://www.figma.com/design/fqzxBUJ4skvFduQAxV2yQt?node-id=938-91308)
- [08 · Настройки и оформление / Контракт и реализация](https://www.figma.com/design/fqzxBUJ4skvFduQAxV2yQt?node-id=939-92652)
- [04 · Детали подписок и управление / Ручной прогноз · ДемоКино](https://www.figma.com/design/fqzxBUJ4skvFduQAxV2yQt?node-id=942-92644)
- [04 · Детали подписок и управление / Детали особых состояний списка](https://www.figma.com/design/fqzxBUJ4skvFduQAxV2yQt?node-id=944-92732)
- [04 · Детали подписок и управление / Подтверждённые находки · компоненты](https://www.figma.com/design/fqzxBUJ4skvFduQAxV2yQt?node-id=949-92804)
- [05 · Календарь и офлайн / Первый вход · связанные данные](https://www.figma.com/design/fqzxBUJ4skvFduQAxV2yQt?node-id=949-92805)
- [02 · Главная и фоновое обновление / Первый вход · связанные компоненты](https://www.figma.com/design/fqzxBUJ4skvFduQAxV2yQt?node-id=949-92806)
- [07 · Архив / Детали новых находок](https://www.figma.com/design/fqzxBUJ4skvFduQAxV2yQt?node-id=958-101164)
- [07 · Архив / Новые находки · компоненты](https://www.figma.com/design/fqzxBUJ4skvFduQAxV2yQt?node-id=958-101165)
- [04 · Детали подписок и управление / Управление новыми подписками](https://www.figma.com/design/fqzxBUJ4skvFduQAxV2yQt?node-id=959-107068)
- [04 · Детали подписок и управление / Ручной прогноз новых подписок](https://www.figma.com/design/fqzxBUJ4skvFduQAxV2yQt?node-id=960-107068)
- [02 · Главная и фоновое обновление / Фоновое обновление · компоненты](https://www.figma.com/design/fqzxBUJ4skvFduQAxV2yQt?node-id=1004-107404)
- [02 · Главная и фоновое обновление / Фоновое обновление · все состояния](https://www.figma.com/design/fqzxBUJ4skvFduQAxV2yQt?node-id=1005-107404)
- [02 · Главная и фоновое обновление / Фоновое обновление · карта проверки и контракт](https://www.figma.com/design/fqzxBUJ4skvFduQAxV2yQt?node-id=1009-118333)
- [01 · ЗОНА · Вход, первый запуск и Motion](https://www.figma.com/design/fqzxBUJ4skvFduQAxV2yQt?node-id=1041-118308)
- [02 · ЗОНА · Главная и фоновое обновление](https://www.figma.com/design/fqzxBUJ4skvFduQAxV2yQt?node-id=1041-118312)
- [03 · ЗОНА · Подписки · списки](https://www.figma.com/design/fqzxBUJ4skvFduQAxV2yQt?node-id=1041-118316)
- [04 · ЗОНА · Детали подписок и управление](https://www.figma.com/design/fqzxBUJ4skvFduQAxV2yQt?node-id=1041-118320)
- [05 · ЗОНА · Календарь и офлайн](https://www.figma.com/design/fqzxBUJ4skvFduQAxV2yQt?node-id=1041-118324)
- [06 · ЗОНА · Находки](https://www.figma.com/design/fqzxBUJ4skvFduQAxV2yQt?node-id=1041-118328)
- [07 · ЗОНА · Архив](https://www.figma.com/design/fqzxBUJ4skvFduQAxV2yQt?node-id=1041-118332)
- [08 · ЗОНА · Настройки и оформление](https://www.figma.com/design/fqzxBUJ4skvFduQAxV2yQt?node-id=1041-118336)
- [00 · ОГЛАВЛЕНИЕ · актуальные разделы прототипа](https://www.figma.com/design/fqzxBUJ4skvFduQAxV2yQt?node-id=1041-118340)
- [00 · FIRST ENTRY EXPERIENCE · маршрут и API](https://www.figma.com/design/fqzxBUJ4skvFduQAxV2yQt?node-id=1074-118308)

### [02 — ГЛАВНАЯ · макеты и компоненты](https://www.figma.com/design/fqzxBUJ4skvFduQAxV2yQt?node-id=201-909)

- [92 · Ранние макеты первого запуска · справочно](https://www.figma.com/design/fqzxBUJ4skvFduQAxV2yQt?node-id=253-2819)
- [94 · Ранние ошибки и восстановление · справочно](https://www.figma.com/design/fqzxBUJ4skvFduQAxV2yQt?node-id=259-4175)
- [91 · Ранние макеты входа · справочно](https://www.figma.com/design/fqzxBUJ4skvFduQAxV2yQt?node-id=260-4931)
- [93 · Ранние результаты и повторный запуск · не реализовывать](https://www.figma.com/design/fqzxBUJ4skvFduQAxV2yQt?node-id=263-4719)
- [90 · Историческая логика состояний · не источник реализации](https://www.figma.com/design/fqzxBUJ4skvFduQAxV2yQt?node-id=264-5395)
- [01 · АКТУАЛЬНО · главная · композиция 390×780](https://www.figma.com/design/fqzxBUJ4skvFduQAxV2yQt?node-id=839-2269)
- [02 · Главная · исходные компоненты и иконки](https://www.figma.com/design/fqzxBUJ4skvFduQAxV2yQt?node-id=839-2598)
- [03 · Главная · интерактивная проверка](https://www.figma.com/design/fqzxBUJ4skvFduQAxV2yQt?node-id=851-2632)
- [Главная · интерактивные варианты · фирменная тёмная](https://www.figma.com/design/fqzxBUJ4skvFduQAxV2yQt?node-id=851-2633)
- [Главная · интерактивные варианты · Фирменная светлая](https://www.figma.com/design/fqzxBUJ4skvFduQAxV2yQt?node-id=854-3546)
- [Главная · интерактивные варианты · Классическая тёмная](https://www.figma.com/design/fqzxBUJ4skvFduQAxV2yQt?node-id=854-3547)
- [Главная · интерактивные варианты · Классическая светлая](https://www.figma.com/design/fqzxBUJ4skvFduQAxV2yQt?node-id=854-3548)
- [Главная · пустой календарь · все темы](https://www.figma.com/design/fqzxBUJ4skvFduQAxV2yQt?node-id=855-5490)
- [Главная · нулевые расходы · все темы](https://www.figma.com/design/fqzxBUJ4skvFduQAxV2yQt?node-id=855-18995)
- [08 · АКТУАЛЬНО · главная · 4 темы × 2 режима](https://www.figma.com/design/fqzxBUJ4skvFduQAxV2yQt?node-id=855-21640)
- [00 · Главная · индекс страницы](https://www.figma.com/design/fqzxBUJ4skvFduQAxV2yQt?node-id=1046-7150)

### [03 — ДИЗАЙН-СИСТЕМА · токены и ассеты](https://www.figma.com/design/fqzxBUJ4skvFduQAxV2yQt?node-id=81-19)

- [01 — Компоненты входа и загрузки](https://www.figma.com/design/fqzxBUJ4skvFduQAxV2yQt?node-id=131-281)
- [02 · Ранние цветовые образцы · справочно; точные токены ниже](https://www.figma.com/design/fqzxBUJ4skvFduQAxV2yQt?node-id=146-548)
- [03 — Пять символов · v06](https://www.figma.com/design/fqzxBUJ4skvFduQAxV2yQt?node-id=222-66)
- [04 — Фон · сеть v06 · единый компонент](https://www.figma.com/design/fqzxBUJ4skvFduQAxV2yQt?node-id=530-2)
- [05 · АКТУАЛЬНО · таблица UI-токенов](https://www.figma.com/design/fqzxBUJ4skvFduQAxV2yQt?node-id=1044-2)
- [06 · АКТУАЛЬНО · ассеты и компоненты](https://www.figma.com/design/fqzxBUJ4skvFduQAxV2yQt?node-id=1044-330)
- [07 · Типографика · зарегистрированные стили](https://www.figma.com/design/fqzxBUJ4skvFduQAxV2yQt?node-id=1044-365)

### [04 — СПЕЦИФИКАЦИЯ · правила и API](https://www.figma.com/design/fqzxBUJ4skvFduQAxV2yQt?node-id=81-22)

- [90 · Исторические вопросы · см. действующую спецификацию](https://www.figma.com/design/fqzxBUJ4skvFduQAxV2yQt?node-id=196-1511)
- [91 · Ранние функциональные требования · справочно](https://www.figma.com/design/fqzxBUJ4skvFduQAxV2yQt?node-id=201-1747)
- [01 — Структура продукта · MVP](https://www.figma.com/design/fqzxBUJ4skvFduQAxV2yQt?node-id=87-14)
- [04 — Стандарты v06 · готовность к передаче](https://www.figma.com/design/fqzxBUJ4skvFduQAxV2yQt?node-id=628-85)
- [00 · АКТУАЛЬНО · согласованные требования](https://www.figma.com/design/fqzxBUJ4skvFduQAxV2yQt?node-id=1046-7164)

### [90 — ИСТОРИЯ · решения и архив](https://www.figma.com/design/fqzxBUJ4skvFduQAxV2yQt?node-id=532-2)

- [История проекта · восстановленная хронология](https://www.figma.com/design/fqzxBUJ4skvFduQAxV2yQt?node-id=532-3)
- [00 · Хронология · принятые и заменённые решения](https://www.figma.com/design/fqzxBUJ4skvFduQAxV2yQt?node-id=1046-7191)
- [01 · Исторические материалы · ссылки](https://www.figma.com/design/fqzxBUJ4skvFduQAxV2yQt?node-id=1046-7218)

### [91 — ЭКСПЕРИМЕНТЫ · не в реализации](https://www.figma.com/design/fqzxBUJ4skvFduQAxV2yQt?node-id=751-14489)

- [Т-Подписки · три идеи для проверки](https://www.figma.com/design/fqzxBUJ4skvFduQAxV2yQt?node-id=751-14490)
- [00 · Эксперименты · исключения](https://www.figma.com/design/fqzxBUJ4skvFduQAxV2yQt?node-id=1046-7230)
