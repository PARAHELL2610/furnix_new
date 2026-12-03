# Интеграция BLUM: анализ ресурсов (шаг 1)

3 декабря 2026 года. Источник: пользовательский архив «ProDS and BXF2», ProDS API 3.6.5 (данные каталога от августа–сентября 2025). Файлы извлечены во временную папку только для чтения. **Сервер ProDS не запускался**, `application_user_config.yaml` не открывался, `manufacturingApproved:false`.

## 1. Главный вывод

| Что нужно | Где есть | Состояние |
|---|---|---|
| Реальные закупочные артикулы, названия (в том числе ukr, rus), цвет | CSV внутри `prods-server-3.6.5.jar` | доступно без запуска сервера |
| Группы изделий, тип детали, сторона, длина, нагрузка | файл Products внутри JAR | доступно без запуска сервера |
| Конфигурации (`AP_…`), формулы, таблицы решений и зависимостей | `catalogues/`, `decision-tables/`, `dependency-tables/` внутри JAR | файлы читаются, но это правила для движка ProDS |
| Комплектность и количества для конкретной мебели | ответ работающего сервера (`order-relevant-articles`) | **не получено** |

Переписывать движок правил ProDS внутри FURNIX не предлагается: это дублирование API и риск получить неподтверждённые количества. Автоматическую комплектацию следует брать из локально запущенного сервера.

## 2. Группы и количества (из файлов 3.6.5)

В файле Products 5481 строка, из них 5479 с `ProductType=Product`. На изделия ProDS ссылаются 2539 разных закупочных артикулов, 2505 из них есть в таблице продаж. Вся таблица продаж содержит 44 594 строки `ItemNumber` и 27 238 разных `OrderRelevantArticleID`; она шире фурнитурного каталога.

Общие изделия входят в несколько групп, поэтому строки не складываются.

| Группа | Изделий | Закупочных артикулов | Конфигураций `AP_` | Обобщённых позиций `GP_` в файле группы |
|---|---:|---:|---:|---:|
| CLIPtop (петли) | 340 | 210 | 29 | 49 |
| AVENTOS (подъёмники) | 252 | 166 | 10 | 118 |
| MOVENTO | 161 | 80 | 7 | 83 |
| TANDEM | 541 | 269 | 14 | 73 |
| LEGRABOX | 1858 | 793 | 13 | 148 |
| MERIVOBOX | 1140 | 362 | 25 | 166 |
| TANDEMBOX | 1067 | 616 | 19 | 91 |
| METABOX | 145 | 75 | 12 | 42 |
| REVEGO | 278 | 99 | 8 | 201 |

Всего конфигураций 137. Числа `GP_` получены поиском по тексту файла и включают ссылки.

**Петли.** По `HingeSystem` (артикулы): CLIP top BLUMOTION 49, CLIP top с пружиной 53, CLIP top без пружины 39, без значения 69 (в основном планки и принадлежности). По `PartType` изделий: Hinge, MountPlate, BlumotionAdapPlate, BlumotionHingeSystems, TipOn, TipOnAdapPlate, AdhesionPlate. INSERTA задаётся признаком крепления, а не отдельной группой.

**Подъёмники.** По `LiftSystemType` (артикулы; названия из `ValueTranslations`): HF 16, HF top 14, HL 15, HL top 14, HS 16, HS top 11, HK top 20, HK-S 3, HK-XS 11, HKi 11, без типа 55.

**Прочее.** Замки, стабилизаторы, демпферы и крепёж представлены значениями `PartType` внутри групп (LockingDevice, ToothedStrip, Linkage, MountPlate и другими), а не отдельными группами.

## 3. Три разных идентификатора

| Понятие | Поле | Пример | Можно ли заказывать |
|---|---|---|---|
| Конфигурация (applicationId) | `AP_…` | `AP_DQEOBY` | нет |
| Изделие ProDS | `APPLICATION_PID` (число), `ArticleID` | `46207548`, `760H4500SU` | нет, само по себе |
| Закупочный артикул | `OrderRelevantArticleID` + цвет | `760H4500S`, `ZN` | да |
| Номер позиции | `ItemNumber` | 8 разных у `760H4500S` | да; правило выбора по файлам не определено |

Обязательные следствия:

- У пары направляющих закупочный артикул записан на правом изделии, у левого поле пустое. Одна строка заказа означает пару.
- `T51.7601` левый и правый имеют одинаковый артикул. Ключ строки BOM должен включать сторону.
- Один артикул имеет несколько `ItemNumber` (у `T51.7601` их 12), предположительно разные упаковки или рынки. Без ответа сервера или подтверждения BLUM номер не выбирать.

## 4. Примеры реальных записей

Это строки файлов, **не ответы API**.

```text
Products:  APPLICATION_PID=46463003; ArticleID=760H4500SU; OrderRelevantArticleID=760H4500SU;
           ProdGroup=MOVENTO; PartType=CabProf; PositionSymmetry=right; NominalLength=450;
           DynCarryCap=40; GenericProducts=GP_MOV_CabProf_ri
Sales:     06596542;760H4500S;ZN;MOVENTO … full extension, runner, 40 kg, NL=450 mm, with locking device, left/right
Sales:     02316638;T51.7601;OR;MOVENTO locking device, right
Sales:     04613825;T51.7601;OR;MOVENTO locking device, left
Sales:     06851015;ZS7M600MU;R737;MOVENTO side stabilisation, NL=600 mm, CW=1400 mm, full extension, for cutting to size
```

Реальных ответов сервера пока нет.

## 5. Методы API (из `swagger.yml`, авторизация basic)

| Назначение | Метод |
|---|---|
| Каталог и группы | `GET /catalog`; `GET`, `POST /{language}/product-systems` |
| Параметры | `/{language}/features/cabinet-features/{productGroup}`; `GET`, `POST /{language}/features/application-selection-features/{productGroup}` |
| Подбор конфигураций | `GET`, `POST /{language}/applications/{productGroup}`; `POST /{language}/applications/suggestion` |
| Конфигурация | `POST /{language}/application/{applicationId}`; `…/featureStructure`; `…/features`; `…/products` |
| **Список для заказа** | `…/{applicationId}/order-relevant-articles/{salesRegion}` |
| BXF2 | `…/{applicationId}/complete-bxf/{salesRegion}`; `…/generateTemplate` |
| Сведения об изделиях | `/{language}/detailed-information/product/{productId}`; `/products/article/{articleId}`; `/products` |
| Обработки и опции | `/detailed-information/machining/{productId}`; `/options/{productId}`; `/options-tree/{productId}` |
| Масса фасада | `/{language}/front-weight-features`; `/calculate-front-weight/{applicationId}` |
| Переводы | `/{language}/translate/{value}`; `/{language}/setting-translations` |

Полные пути и схемы запросов брать из `swagger.yml`; строки таблицы с `…` продолжают префикс `/{language}/application/{applicationId}`. По swagger список для заказа полон, когда заданы все параметры конфигурации. По руководству список окончателен после выбора принадлежностей и MotionTech.

## 6. Параметры

Параметры вида `range` и `choice`, общие для всех конфигураций группы в файлах каталога. Это не подтверждённый список обязательных: обязательность должен сообщать метод `features`, часть параметров получает значения по умолчанию.

| Группа | Параметров в конфигурации | Общие |
|---|---|---|
| Петли | 31–42 | FrontWidth_X, FrontHeight_Y, FrontThickness_Z, FrontWeight, NumbHinges, TopHingePos, BottomHingePos, наложения, толщины панелей корпуса, ApplicationSide, планка и TIP-ON |
| AVENTOS | 19–41 | FrontWeight, FrontThickness_Z, FrontVersion, InnerCabWidth, InnerCabDepth, наложения, толщины панелей |
| MOVENTO | 16–22 | InnerCabWidth, InnerCabHeight, InnerCabDepth, NominalLength, DynCarryCap, TotalWeightPullOut, MotionTech, Synchronisation, SideStab, DepthAdjust, AssembleReserve, толщины дна и передней стенки, RecessDepth |
| TANDEM | 13–20 | InnerCabWidth, InnerCabHeight, InnerCabDepth, NominalLength, MotionTech, Synchronisation, RecessDepth, толщины |
| LEGRABOX | 18–26 | внутренние размеры, NominalLength, MotionTech, AssembleReserve, ColourFinishDrawerSide |
| MERIVOBOX | 17–24 | то же плюс DynCarryCap, TotalWeightPullOut, Synchronisation |
| TANDEMBOX | 12–23 | внутренние размеры, NominalLength, MotionTech, TotalWeightPullOut, ColourFinishDrawerSide |
| METABOX | 8–15 | внутренние размеры, NominalLength, MotionTech, PullOutBaseFix, толщины |
| REVEGO | 18–25 | внутренние размеры, CabDesign, PlanningApproach, FrontThickness_Z, зазоры |

Для петель в каталоге есть признаки `NumbHinges`, `NumbHingesRecommended`, `NumbHingesPossible`, для AVENTOS — `NumbHingesCalculated`, `NumbLiftMech`. Значит, количество петель и силовых механизмов должен возвращать ProDS.

## 7. Контроль 3860 / 1.СБ

Файл `FURNIX_REFERENCE_3860_1SB.json` в папках «Рабочий стол», «Документы», «Загрузки» **не найден**. Сравнение не выполнено. В репозитории есть только эталоны 2.СБ.

| Контрольная строка | Что подтверждено файлами 3.6.5 | Не подтверждено |
|---|---|---|
| `760H4500S` ×2 | артикул есть: пара лев./прав., NL 450, 40 кг, под замки, ZN | количество, `ItemNumber` |
| `T51.7601` лев. ×2, прав. ×2 | артикул есть, стороны различаются изделием и названием, OR (есть и R737) | количество, цвет, `ItemNumber` |
| `ZS7M600MU` ×2 | артикул есть: боковая стабилизация до 600 мм, под раскрой, R737 | количество при NL 450 |
| Вал стабилизатора ×2, 399 мм | в правилах это `GP_MOV_Linkage_SideStab` (изделие `ZST.1051-1W`, 1051 мм), `OrderRelevance=no`, тип набора `SideStabSet` | что вал входит в строку `ZS7M600MU`; длина 399 |
| Крепёж, демпферы, опоры | — | нужен эталон |

Формула `Cuttable` и `CuttingLength_X` связывает длину вала с `InnerCabWidth` через 315 мм. Если длина реза равна `InnerCabWidth − 315`, то 399 мм соответствует внутренней ширине 714 мм. Это толкование знака в формуле, его нужно проверить по ответу сервера и чертежу.

## 8. Нынешнее состояние FURNIX

`tech-data/blum-selector.json` содержит 144 записи, из них артикул есть только у 7; остальные — конфигурации `AP_…`, которые сейчас показываются в выборе наравне с изделиями.

## 9. Предлагаемая структура данных

- `items`: `id`, `manufacturer`, `category`, `product_group`, `series`, `model`, `article`, `name{ukr,rus,eng}`, `description`, `color`, `mounting_type`, `side`, `compatible_products`, `unit`, `package_quantity`, `item_numbers[]`, `source{file,version}`, `last_sync`, `validation_status`.
- `applications` (отдельно от артикулов): `application_id`, `product_group`, `name`, `inputs[]`.
- `component_relations`: заполняется только из ответа ProDS: `parent`, `application_id`, `inputs_hash`, `article`, `side`, `color`, `quantity_per_set`, `unit`, `source`, `received_at`.

Единица измерения и количество в упаковке в просмотренных столбцах не найдены: такие поля остаются пустыми.

## 10. План

| Шаг | Содержание | Что нужно |
|---|---|---|
| B1 | Импорт артикулов из архива пользователя в локальную папку вне Git; зависимые списки, поиск, фильтры, карточка; `AP_` убраны из закупочного выбора | ничего |
| B2 | Ручной выбор артикула и количества в BOM со статусом `UNVERIFIED`, сохранение в проекте | ничего |
| B3 | Локальный запуск ProDS и посредник на Python; пароль только на стороне посредника | Java 17, учётные данные, права на использование |
| B4 | Передача геометрии FURNIX в ProDS, комплектность, количества, общий BOM | B3 |
| B5 | Контроль 3860 / 1.СБ | эталонный файл, B4 |
| B6 | Разбор обработок BXF2 и сопоставление с деталями; без автоматических отверстий | B4 |

## 11. Что нужно от владельца проекта

1. Установить Java 17 (руководство указывает Temurin с adoptium.net) или разрешить загрузку.
2. Самостоятельно настроить учётные данные ProDS; не присылать пароль в чат и не добавлять в Git.
3. Проверить лицензию: `LICENSE.txt` сервера ссылается на отдельное соглашение Blum/Cloudflight. Нужно право запускать сервер, хранить результаты и переносить данные в FURNIX. До этого данные BLUM не коммитить и не публиковать.
4. Дать `FURNIX_REFERENCE_3860_1SB.json`.
5. Подтвердить регион продаж. Для Украины в `SalesRegion_API` указан `ML096`. По `ProductAvailability_API` в нём доступны: LEGRABOX, MERIVOBOX, TANDEMBOX, METABOX, MOVENTO, TANDEM, CLIPtop, REVEGO и из AVENTOS только HF top, HK top, HK-S, HK-XS, HKi, HL top, HS top (без HF, HL, HS прежних серий).
