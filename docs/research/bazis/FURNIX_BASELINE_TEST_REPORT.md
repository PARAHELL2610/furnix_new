# FURNIX CAD · Контрольные проверки этапа 0

1 декабря 2026 года. Локальный Windows, Node.js v26.13.0, ревизия `1650662`.

| Команда или вход | Фактический результат | Интерпретация |
|---|---|---|
| `node --test tests/*.test.mjs` | Exit 0, 73/73 PASS, 0 fail, 0 skip | Покрыты, среди прочего, история через сценарии редактора, координаты, изменения сцены, импорт и экспорт, ручной и производный крепёж |
| `node tools/validate-precision.mjs` | Exit 0, NOT_SUPPORTED, productionReady=false. 342 PASS, 0 FAIL, 165 UNVERIFIED, 1 NOT_SUPPORTED. 7 панелей, 102 записи присадки, 16 строк исходной BOM, 12 панелей legacy | Проверка прошла как диагностический сценарий. Список присадки и исходная BOM имеют справочный статус |
| `node tools/compare-hardware-bom.mjs` | Exit 2, UNVERIFIED, сравнение FAIL, 0/16, 18 диагностик, exportReady=false, manufacturingReady=false | Диагностики включают статус, расхождение количества строк и 16 отсутствующих позиций |
| `node tools/test-drawer-calculator.mjs` | Exit 0, 191 проверка | Регрессии калькулятора |
| `node tools/test-drawer-ui.mjs` | Exit 0, 9 проверок | Модель интерфейса ящиков |
| `runLiftSelfChecks` из `lift-calculator.js` | 92/92 | GIFF Alto |
| `runHafeleSelfChecks` из `hafele-free-space.js` | 554/554 | Free Space |
| `runFreeFlap315Checks`, `runFreeFlap17Checks` из соответствующих модулей | 61/61 и 45/45 | Free Flap 3.15 и 1.7 C |

Функции самопроверок вызваны через импорт ES-модулей и проверку `ok` и длины `checks`. Они проверяют соответствие локальным таблицам и сценариям. Независимые производственные образцы, ручные проверки браузера и внешний конфигуратор BLUM не запускались. SHA-256 `tests/fixtures/bom_2x_expected.json` совпал с ранее зафиксированным `D4B28BD6F0A2F9BEE14736997AAEE93620AAB3477058CCC4814801DF4D0A234A`. Формулы и эталоны не редактировались.
