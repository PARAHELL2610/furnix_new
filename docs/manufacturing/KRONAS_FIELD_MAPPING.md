# Відповідність полів FURNIX і KRONAS

Типи звірено з розділом «Повний варіант» оригінальної специфікації. Обов’язковість нижче описує локальний профіль.

| FURNIX | KRONAS | Тип | Одиниця | Перетворення | Обов’язковість | Джерело | Стан |
|---|---|---|---|---|---|---|---|
| Адаптер | schema_version, creator | number, object | — | Версія 1.0, FURNIX CAD | Так | Загальні | Є |
| Ресурси та налаштування | project.id/name/locale/units/currency | string/number, strings | mm, UAH | Поточні ID та назва, uk/ru/en | Так | Загальні | Є |
| Дані проєкту / постачальника | project.department/created_at/updated_at | string/number, ISO8601/null | — | Явна філія, дати з моделі або null | Філія опційна | Загальні | Є |
| Код і товщина | materials[].id | string | мм у ключі | Складений ID | Так | Матеріали | Є |
| Підтверджене зіставлення | materials[].article/name/type/width/height/thickness/texture_direction | string/number, strings/enums, numbers | мм | Артикул і параметри листа | Так, type і direction допускають null | Матеріали | Є |
| Постформінг | materials[].double_rounding | number/null | — | 1 для 2U, null для 1U | Опційно | Уточнення KRONAS §5 | Є |
| Клієнтський матеріал | materials[].parts/client_id | array, string/number/null | мм у parts | Окреме зіставлення | Опційно | Уточнення KRONAS §10 | Непідтримуване зіставлення блокується |
| Зіставлення крайки | edges[].id/article/name/type/laser/width/thickness | string/number, string, enum, boolean, numbers | мм | Індекс створюється окремо від ID | Для призначених крайок | Крайки | Є |
| Явний вибір | glue.id/type/color | object з опційним ID та enums | — | Заданий користувачем | Для крайкованих деталей у профілі FURNIX | Уточнення KRONAS §§6, 11 | Є |
| ID і назва модулів | products[].id/name | string/number, string | — | ID з редактора | Так | Продукти | Є |
| Зіставлення фурнітури | furnitures[].article/name/measure/count/service_type | strings, enum, number, enum/null | rm/set/pr/pcs/шт | Кількість з моделі | Для включеної фурнітури | Фурнітура | Є |
| Деталь і модуль | details[].id/productId/name/detailName/count | string/number, strings, number | шт | ID як пара ідентифікаторів | Так, detailName допускає null | Деталі | Є |
| length/width/thickness, матеріал | details[].l/h/w/material | numbers | мм, індекс | Чистові габарити по X та Y, округлення до 3 знаків | Так | Уточнення KRONAS §§3, 9 | Є |
| Метадані деталі | details[].isRotateTexture/detailDescription/facade | boolean, string, boolean/null | — | Поворот за явним станом; фасади з моделі | Так | Деталі | Є |
| L1/L2/W1/W2 і зіставлення сторін | details[].edges | object | індекс/null | top/bottom/left/right, перший індекс 0 | Так | Деталі та існуючий CSV | Є |
| Попереднє збільшення | details[].preCutting | object | мм/null | Поле пропускається | Опційно | Уточнення KRONAS §2 | Заданий припуск потребує окремого завдання |
| Локальні лицьові отвори | details[].holes[].x/y/z/diam/side/depth/vector/comment | numbers, enum, string/null | мм | Плоске перетворення, z/vector null | За наявності | Деталі, отвори | Лицьові |
| Пази, кути, торці, контури, фрезерування, вирізи | details[].rects/corners/bevels/contour/mills/cutouts | arrays | мм | Базово порожні, за наявності операцій звіт блокує експорт | Так | Деталі | Потрібна верифікація |
| Зшивка / розсувна система | multiplicity / sliding_system | objects | мм, частки | Опційні секції | За наявності | Деталі, розсувні системи | Відкладено |
