"""Compare the original Novyj-korpus.bxf2 with a CSV and JSON saved from FURNIX."""
import csv
import hashlib
import json
import math
import sys
import xml.etree.ElementTree as ET
from pathlib import Path

PANELS = {
    ("left", "doorId"): ("Левый фасад", "ID00107", 3, 1, (0, 0, 1), 601.5),
    ("right", "doorId"): ("Правый фасад", "ID00112", 1197, -1, (0, 0, 1), 601.5),
    ("left", "sideId"): ("Левая боковина", "ID00104", 600, -1, (-1, 0, 0), 18),
    ("right", "sideId"): ("Правая боковина", "ID00105", 600, -1, (1, 0, 0), 1182),
}


def transform(vector, link, direction=False):
    for step in link.findall("./transformations/transformation"):
        if step.get("rotation"):
            *axis, angle = map(float, step.get("rotation").split())
            cosine, sine = math.cos(math.radians(angle)), math.sin(math.radians(angle))
            dot = sum(a * b for a, b in zip(axis, vector))
            cross = [axis[(i + 1) % 3] * vector[(i + 2) % 3] -
                     axis[(i + 2) % 3] * vector[(i + 1) % 3] for i in range(3)]
            vector = [cosine * v + sine * c + (1 - cosine) * dot * a
                      for v, c, a in zip(vector, cross, axis)]
        elif not direction:
            vector = [v + float(t) for v, t in zip(vector, step.get("translation").split())]
    return vector


def extract(source):
    root = ET.fromstring(source)
    for element in root.iter():
        element.tag = element.tag.rsplit("}", 1)[-1]
    index = {element.get("id"): element for element in root.iter() if element.get("id")}
    result = {}
    for key, (_, part_id, base, sign, normal, face_coordinate) in PANELS.items():
        door = key[1] == "doorId"
        part = index[part_id]
        placement = root.find(f".//partLink[@referenceId='{part_id}']")
        rows = []
        for inherited in part.findall("./inheritedMachinings/inheritedMachining"):
            component = inherited.find("componentLink")
            for ref in inherited.findall("./machiningGroupLinkReferences/machiningGroupLinkReference"):
                group = index[ref.get("referenceId")]
                for link in index[group.get("referenceId")].findall("./machiningLinks/machiningLink"):
                    machining = index[link.get("referenceId")]
                    point = (0, 0, 0)
                    axis = tuple(map(float, machining.get("depthOrientation").split()))
                    for transform_link in (link, group, component, placement):
                        point = transform(point, transform_link)
                        axis = transform(axis, transform_link, direction=True)
                    assert tuple(round(value) for value in axis) == normal, part_id
                    assert math.isclose(point[2 if door else 0], face_coordinate, abs_tol=1e-8), part_id
                    rows.append((round(sign * (point[0 if door else 2] - base), 6),
                                 round(point[1] - (3 if door else 0), 6),
                                 2 * float(machining.get("radius")), float(machining.get("depth"))))
        result[key] = sorted(rows)
    return result


def main(source_path, csv_path, project_path):
    source = Path(source_path).read_bytes()
    bxf_rows = extract(source)
    fixture_path = Path(__file__).parent.parent / "tests/fixtures/blum-71b3550-bxf.json"
    fixture = json.loads(fixture_path.read_text(encoding="utf-8"))
    assert hashlib.sha256(source).hexdigest() == fixture["sha256"]
    project = json.loads(Path(project_path).read_text(encoding="utf-8-sig"))
    pairs = project["products"][0]["parameters"]["constructionOptions"]["hinges"]["installation"]["pairs"]
    ids = {key: next(pair[key[1]] for pair in pairs if pair["side"] == key[0]) for key in PANELS}
    with Path(csv_path).open(encoding="utf-8-sig", newline="") as stream:
        rows = list(csv.reader(stream, delimiter=";"))[1:]
    assert len(rows) == 30
    assert len({(row[1], *row[5:11]) for row in rows}) == len(rows), "Duplicate operation"
    print("| Панель / операция | Blum (X; Y; Ø; глубина), мм | FURNIX, мм | Δ, мм | Статус |")
    print("|---|---|---|---|---|")
    for key, (name, part_id, *_) in PANELS.items():
        verified = bxf_rows[key]
        stored = next(panel["operations"] for panel in fixture["panels"].values() if panel["bxfPart"] == part_id)
        assert verified == sorted(map(tuple, stored)), f"Fixture differs from BXF: {part_id}"
        panel_rows = [row for row in rows if row[1] == ids[key]]
        expected_anchor = (
            f"от {'левой' if key[0] == 'left' else 'правой'} петлевой кромки / снизу"
            if key[1] == "doorId" else "от передней кромки / снизу"
        )
        # VERIFIED and CONFLICT identify earlier diagnostic exports.
        statuses = {"VALIDATED", "VERIFIED"}
        if key[1] == "sideId":
            statuses.add("CONFLICT")
        assert all(row[4:7] == ["drilling", "внутрішня", expected_anchor] and row[13] in statuses
                   for row in panel_rows), part_id
        actual = sorted(tuple(map(float, row[7:11])) for row in panel_rows)
        assert actual == verified, f"{part_id}: FURNIX {actual}, Blum {verified}"
        for i, (expected, observed) in enumerate(zip(verified, actual), 1):
            expected_text = " / ".join(f"{n:g}" for n in expected)
            observed_text = " / ".join(f"{n:g}" for n in observed)
            print(f"| {name} `{part_id}`, {i} | {expected_text} | {observed_text} | 0 / 0 / 0 / 0 | PASS |")


if __name__ == "__main__":
    main(*sys.argv[1:])
