# /// script
# requires-python = ">=3.11"
# dependencies = ["xlsxwriter==3.2.9", "python-docx==1.2.0"]
# ///
"""Builds the free club templates in public/recursos/kit-academias.

    uv run scripts/club-kit/build.py

Every name in the examples is invented. The formulas only use functions that
work the same in Excel, Google Sheets, Numbers and LibreOffice. `value=` is the
result shown by viewers that do not calculate (a phone preview), worked out for
the example dates, which are all in the past.
"""

from datetime import date, datetime
from pathlib import Path

import xlsxwriter
from docx import Document
from docx.enum.text import WD_COLOR_INDEX
from docx.shared import Cm, Pt, RGBColor
from xlsxwriter.utility import xl_rowcol_to_cell as cell

OUT = Path(__file__).resolve().parents[2] / "public" / "recursos" / "kit-academias"
STAMP = datetime(2026, 12, 24)
CREDIT = "Plantilla gratuita de Zaltyko: zaltyko.com/recursos/kit-academias. Los nombres son inventados."
# A viewer that does not calculate would show 0 for an empty string.
EMPTY = " "
INK, SOFT, FILL, LINE, RED = "#161A3A", "#5A5F80", "#F1F1F7", "#C9CBDD", "#B3260F"


class Book:
    """A workbook with the few formats all the templates share."""

    def __init__(self, name: str, title: str):
        self.book = xlsxwriter.Workbook(OUT / name)
        self.book.set_properties({"title": title, "author": "Zaltyko", "created": STAMP})
        self.title = self.format(bold=True, font_size=18)
        self.hint = self.format(font_color=SOFT, text_wrap=True, valign="top")
        self.head = self.format(bold=True, bg_color=FILL, bottom=1, text_wrap=True, valign="vcenter")
        self.head_date = self.format(bold=True, bg_color=FILL, bottom=1, num_format="dd/mm", align="center")
        self.text = self.format(bottom=1)
        self.center = self.format(bottom=1, align="center")
        self.date = self.format(bottom=1, num_format="dd/mm/yyyy", align="left")
        self.euros = self.format(bottom=1, num_format='#,##0.00 "€"')
        self.percent = self.format(bottom=1, num_format="0%", align="center")
        self.bold = self.format(bottom=1, bold=True, align="center")
        self.bold_euros = self.format(bottom=1, bold=True, num_format='#,##0.00 "€"')
        self.alert = self.book.add_format({"font_color": RED, "bold": True, "bg_color": "#FBE9E5"})

    def format(self, **options):
        return self.book.add_format(
            {"font_name": "Arial", "font_size": 11, "font_color": INK, "bottom_color": LINE, **options}
        )

    def sheet(self, name: str, title: str, hint: str, last_col: int, landscape: bool = True):
        sheet = self.book.add_worksheet(name)
        sheet.hide_gridlines(2)
        sheet.set_paper(9)
        sheet.fit_to_pages(1, 0)
        if landscape:
            sheet.set_landscape()
        sheet.set_footer(f"&8{CREDIT}")
        sheet.write(0, 0, title, self.title)
        sheet.merge_range(1, 0, 1, last_col, hint, self.hint)
        sheet.set_row(0, 28)
        sheet.set_row(1, 34)
        return sheet

    def help(self, lines: list[str]):
        sheet = self.book.add_worksheet("Cómo se usa")
        sheet.hide_gridlines(2)
        sheet.set_column(0, 0, 90)
        sheet.write(0, 0, "Cómo se usa", self.title)
        wrap = self.format(text_wrap=True, valign="top")
        for row, line in enumerate([*lines, "", CREDIT], start=2):
            sheet.write(row, 0, line, wrap)

    def close(self):
        self.book.close()


def attendance():
    kit = Book("control-asistencia.xlsx", "Control de asistencia")
    first, days, rows = 2, 16, 30
    last = first + days - 1
    held, absent, told, late, rate, streak = range(last + 1, last + 7)
    sheet = kit.sheet(
        "Asistencia",
        "Control de asistencia",
        "Marca solo a quien no ha venido: F si falta, A si ha avisado, T si llega tarde. "
        "Una celda vacía de un día ya pasado cuenta como que vino.",
        streak,
    )
    sheet.write(2, 0, "Grupo", kit.head)
    sheet.write(2, 1, "Base 1", kit.text)
    head = 4
    sheet.write(head, 0, "Nº", kit.head)
    sheet.write(head, 1, "Gimnasta", kit.head)
    example_days = [date(2026, 12, day) for day in (1, 3, 10, 15, 17, 22)]
    for index in range(days):
        if index < len(example_days):
            sheet.write_datetime(head, first + index, datetime.combine(example_days[index], datetime.min.time()), kit.head_date)
        else:
            sheet.write_blank(head, first + index, None, kit.head_date)
    for col, label in ((held, "Clases"), (absent, "Faltas"), (told, "Avisó"), (late, "Tarde"), (rate, "Ha venido"), (streak, "Seguidas sin venir")):
        sheet.write(head, col, label, kit.head)
    examples = [
        ("Alma Vidal", ["", "", "A", "", "", ""]),
        ("Noa Vidal", ["", "", "", "", "T", ""]),
        ("Aitana Rey", ["", "", "", "F", "F", "A"]),
        ("Claudia Sanz", ["", "F", "", "", "", ""]),
    ]
    dates = f"{cell(head, first, True, True)}:{cell(head, last, True, True)}"
    for index in range(rows):
        row = head + 1 + index
        name, marks = examples[index] if index < len(examples) else ("", [])
        sheet.write(row, 0, index + 1, kit.center)
        sheet.write(row, 1, name, kit.text)
        for day in range(days):
            sheet.write(row, first + day, marks[day] if day < len(marks) else "", kit.center)
        who = cell(row, 1, col_abs=True)
        line = f"{cell(row, first, col_abs=True)}:{cell(row, last, col_abs=True)}"
        came_last = max((i + 1 for i, mark in enumerate(marks) if mark in ("", "T")), default=0)
        away = sum(mark in ("F", "A") for mark in marks)
        total = len(marks)
        when = lambda formula: f'=IF({who}="","",{formula})'
        shown = lambda value: value if name else EMPTY
        sheet.write_formula(row, held, when(f'COUNTIFS({dates},">0",{dates},"<="&TODAY())'), kit.center, shown(total))
        for col, mark in ((absent, "F"), (told, "A"), (late, "T")):
            sheet.write_formula(row, col, when(f'COUNTIFS({line},"{mark}",{dates},"<="&TODAY())'), kit.center, shown(marks.count(mark)))
        held_cell, absent_cell, told_cell = (cell(row, col, col_abs=True) for col in (held, absent, told))
        sheet.write_formula(
            row, rate, when(f'IF({held_cell}=0,"",({held_cell}-{absent_cell}-{told_cell})/{held_cell})'), kit.percent,
            shown((total - away) / total if total else EMPTY),
        )
        # Classes held after the day of the last one she came to.
        came = f'SUMPRODUCT(MAX({dates}*({dates}<=TODAY())*(({line}="")+({line}="T"))))'
        sheet.write_formula(
            row, streak, when(f'COUNTIFS({dates},">"&{came},{dates},"<="&TODAY())'), kit.bold, shown(total - came_last)
        )
    marks_range = (head + 1, first, head + rows, last)
    sheet.data_validation(*marks_range, {
        "validate": "list", "source": ["F", "A", "T"],
        "error_title": "Solo F, A o T", "error_message": "Deja la celda vacía si ha venido. No escribas el motivo.",
    })
    sheet.conditional_format(*marks_range, {"type": "cell", "criteria": "==", "value": '"F"', "format": kit.alert})
    sheet.conditional_format(head + 1, streak, head + rows, streak, {
        "type": "formula",
        "criteria": f"=AND(ISNUMBER({cell(head + 1, streak, col_abs=True)}),{cell(head + 1, streak, col_abs=True)}>=3)",
        "format": kit.alert,
    })
    sheet.set_column(0, 0, 8)
    sheet.set_column(1, 1, 24)
    sheet.set_column(first, last, 6.5)
    sheet.set_column(held, streak, 10)
    sheet.set_row(head, 32)
    sheet.freeze_panes(head + 1, 2)
    kit.help([
        "1. Haz una copia de este archivo por grupo y cambia el nombre de arriba.",
        "2. Escribe las gimnastas una vez y las fechas de entrenamiento en la fila gris, en orden y sin dejar huecos.",
        "3. En cada clase marca solo a quien no ha venido: F si falta, A si ha avisado, T si llega tarde.",
        "4. «Seguidas sin venir» se pone en rojo a partir de tres. Escribe a esa familia el mismo día.",
        "5. No apuntes el motivo de una falta: una enfermedad o una lesión son datos de salud.",
        "6. Cada mes, duplica la hoja y cambia las fechas.",
    ])
    kit.close()


def fees():
    kit = Book("cuotas-familias.xlsx", "Cuotas de las familias")
    first, rows = 4, 60
    months = ["Sep", "Oct", "Nov", "Dic", "Ene", "Feb", "Mar", "Abr", "May", "Jun", "Jul"]
    last = first + len(months) - 1
    owes, since, note = last + 1, last + 2, last + 3
    sheet = kit.sheet(
        "Cuotas",
        "Cuotas de las familias",
        "Una fila por familia. Escribe en cada mes lo que ha pagado. «Debe» solo cuenta los meses cuyo día de pago ya ha pasado.",
        note,
    )
    names, due, body = 4, 5, 6
    end = body + rows - 1
    owes_range = f"{cell(body, owes, True, True)}:{cell(end, owes, True, True)}"
    for col, label in enumerate(("Quién paga", "Gimnastas", "Cuota al mes", "Paga desde")):
        sheet.write(names, col, label, kit.head)
        sheet.write(due, col, "Día de pago de cada mes" if col == 0 else "", kit.head)
    due_dates = [date(2026, 9 + i, 5) if i < 4 else date(2027, i - 3, 5) for i in range(len(months))]
    for index, label in enumerate(months):
        sheet.write(names, first + index, label, kit.head)
        sheet.write_datetime(due, first + index, datetime.combine(due_dates[index], datetime.min.time()), kit.head_date)
    for col, label in ((owes, "Debe"), (since, "Desde"), (note, "Nota")):
        sheet.write(names, col, label, kit.head)
        sheet.write(due, col, "", kit.head)
    examples = [
        ("Pilar Ruiz", "Alma y Noa", 80, date(2026, 9, 1), [80, 80, 80, 80], ""),
        ("Marcos Rey", "Aitana", 45, date(2026, 9, 1), [45, 45, 20], "Acordado con dirección 12/11"),
        ("Nuria Sanz", "Claudia", 45, date(2026, 10, 1), [0, 45, 45, 45], ""),
    ]
    today = STAMP.date()
    label_range = f"{cell(names, first, True, True)}:{cell(names, last, True, True)}"
    dates = f"{cell(due, first, True, True)}:{cell(due, last, True, True)}"
    total_owed = debtors = 0
    for index in range(rows):
        row = body + index
        example = examples[index] if index < len(examples) else None
        who, girls, fee, start, paid, text = example or ("", "", "", None, [], "")
        sheet.write(row, 0, who, kit.text)
        sheet.write(row, 1, girls, kit.text)
        sheet.write(row, 2, fee, kit.euros)
        sheet.write_datetime(row, 3, datetime.combine(start, datetime.min.time()), kit.date) if start else sheet.write_blank(row, 3, None, kit.date)
        for month in range(len(months)):
            amount = paid[month] if month < len(paid) and paid[month] else None
            sheet.write(row, first + month, amount, kit.euros) if amount else sheet.write_blank(row, first + month, None, kit.euros)
        payer, amount_cell, from_cell = (cell(row, col, col_abs=True) for col in (0, 2, 3))
        line = f"{cell(row, first, col_abs=True)}:{cell(row, last, col_abs=True)}"
        counts = f"({dates}<=TODAY())*({dates}>={from_cell})"
        missing = [
            (i, fee - (paid[i] if i < len(paid) else 0))
            for i in range(len(months))
            if example and due_dates[i] <= today and due_dates[i] >= start and (paid[i] if i < len(paid) else 0) < fee
        ]
        debt = sum(amount for _, amount in missing)
        total_owed += debt
        debtors += debt > 0
        sheet.write_formula(
            row, owes, f'=IF({payer}="","",SUMPRODUCT({counts}*({line}<{amount_cell})*({amount_cell}-{line})))',
            kit.bold_euros, debt if example else EMPTY,
        )
        # The first due day that is not paid in full; 99999 puts the others last.
        oldest = f"SUMPRODUCT(MIN({dates}+99999*(1-{counts}*({line}<{amount_cell}))))"
        sheet.write_formula(
            row, since, f'=IF({payer}="","",IF({cell(row, owes, col_abs=True)}=0,"",INDEX({label_range},1,MATCH({oldest},{dates},0))))',
            kit.center, months[missing[0][0]] if missing else EMPTY,
        )
        sheet.write(row, note, text, kit.text)
    sheet.write(2, 0, "Falta por cobrar", kit.head)
    sheet.write_formula(2, 1, f"=SUM({owes_range})", kit.bold_euros, total_owed)
    sheet.write(2, 2, "Familias que deben", kit.head)
    sheet.write_formula(2, 3, f'=COUNTIF({owes_range},">0")', kit.bold, debtors)
    sheet.set_row(2, 32)
    sheet.data_validation(body, first, end, last, {
        "validate": "decimal", "criteria": ">=", "value": 0,
        "error_title": "Solo números", "error_message": "Escribe lo que ha pagado, sin el símbolo del euro.",
    })
    sheet.conditional_format(body, owes, end, owes, {
        "type": "formula",
        "criteria": f"=AND(ISNUMBER({cell(body, owes, col_abs=True)}),{cell(body, owes, col_abs=True)}>0)",
        "format": kit.alert,
    })
    sheet.set_column(0, 1, 20)
    sheet.set_column(2, 3, 13)
    sheet.set_column(first, last, 9.5)
    sheet.set_column(owes, since, 11)
    sheet.set_column(note, note, 30)
    sheet.freeze_panes(body, 1)
    kit.help([
        "1. Cambia en la segunda fila gris el día en que vence cada mes.",
        "2. Escribe una fila por familia: quien paga, sus gimnastas, lo que paga al mes entre todas y desde qué día.",
        "3. Cuando llegue un pago, escribe el importe en su mes. Si paga una parte, escribe esa parte.",
        "4. «Debe» suma lo que falta de los meses ya vencidos y «Desde» dice cuál es el más antiguo.",
        "5. Si un mes no se cobra, escribe en él la cuota completa y pon el motivo en la nota: «acordado con dirección».",
        "6. No apuntes enfermedades ni problemas de la familia. Y comparte el archivo solo con quien lleva los cobros.",
    ])
    kit.close()


def groups():
    kit = Book("grupos-y-entrenadoras.xlsx", "Grupos, aparatos y entrenadoras")
    group_names = ["Mini", "Base 1 y 2", "Base 3 y 4", "Rítmica", "", ""]
    clash, name_col, cap_col = 7, 9, 10
    sheet = kit.sheet(
        "Aparatos y horas",
        "Aparatos y horas",
        "Una hoja por día. Elige qué hace cada grupo en cada bloque. Si coinciden más grupos de los que caben en un aparato, sale en rojo.",
        cap_col,
    )
    head, rows = 3, 14
    top, end = head + 1, head + rows
    sheet.write(head, 0, "Bloque", kit.head)
    for index, name in enumerate(group_names):
        sheet.write(head, 1 + index, name, kit.head)
    sheet.write(head, clash, "¿Choque?", kit.head)
    sheet.write(head, name_col, "Aparato", kit.head)
    sheet.write(head, cap_col, "Grupos a la vez", kit.head)
    apparatus = [
        ("Calentamiento", 9), ("Suelo", 1), ("Barra de equilibrio", 1), ("Paralelas", 1), ("Salto", 1), ("Arcos", 1),
        ("Anillas", 1), ("Barra fija", 1), ("Tapiz 1", 1), ("Tapiz 2", 1), ("Flexibilidad", 9), ("Juegos", 9), ("Descanso", 9),
    ]
    plan = [
        ("17:00", ["Calentamiento", "Calentamiento", "Calentamiento", "Calentamiento"]),
        ("17:15", ["Suelo", "Barra de equilibrio", "Paralelas", "Tapiz 1"]),
        ("17:40", ["Barra de equilibrio", "Paralelas", "Salto", "Tapiz 1"]),
        ("18:05", ["Juegos", "Suelo", "Barra de equilibrio", "Flexibilidad"]),
        ("18:30", ["", "Suelo", "Suelo", "Tapiz 1"]),
    ]
    names = f"{cell(top, name_col, True, True)}:{cell(end, name_col, True, True)}"
    caps = f"{cell(top, cap_col, True, True)}:{cell(end, cap_col, True, True)}"
    # More groups at once than the apparatus holds.
    full = lambda here, line: f'IF({here}="",FALSE(),COUNTIF({line},{here})>SUMIF({names},{here},{caps}))'
    for index in range(rows):
        row = top + index
        hour, work = plan[index] if index < len(plan) else ("", [])
        sheet.write(row, 0, hour, kit.text)
        for group in range(len(group_names)):
            sheet.write(row, 1 + group, work[group] if group < len(work) else "", kit.text)
        line = f"{cell(row, 1, col_abs=True)}:{cell(row, 6, col_abs=True)}"
        room = dict(apparatus)
        crowded = any(item and work.count(item) > room[item] for item in work)
        sheet.write_formula(
            row, clash, f'=IF(OR({",".join(full(cell(row, col, col_abs=True), line) for col in range(1, 7))}),"Choque","")',
            kit.bold, "Choque" if crowded else EMPTY,
        )
        thing, capacity = apparatus[index] if index < len(apparatus) else ("", "")
        sheet.write(row, name_col, thing, kit.text)
        sheet.write(row, cap_col, capacity, kit.center)
    sheet.data_validation(top, 1, end, 6, {
        "validate": "list", "source": f"={names}",
        "error_title": "No está en la lista", "error_message": "Añade primero el aparato en la lista de la derecha.",
    })
    here = cell(top, 1)
    line = f"{cell(top, 1, col_abs=True)}:{cell(top, 6, col_abs=True)}"
    sheet.conditional_format(top, 1, end, 6, {
        "type": "formula", "criteria": f"={full(here, line)}", "format": kit.alert,
    })
    sheet.set_column(0, 0, 10)
    sheet.set_column(1, 6, 19)
    sheet.set_column(clash, clash, 11)
    sheet.set_column(8, 8, 3)
    sheet.set_column(name_col, name_col, 20)
    sheet.set_column(cap_col, cap_col, 11)
    sheet.set_row(head, 32)
    sheet.freeze_panes(top, 1)

    classes = kit.sheet("Clases", "Quién da cada clase", "Cada clase, con su titular y su suplente. Si falta una de las dos, sale en rojo.", 5)
    for col, label in enumerate(("Día", "Hora", "Grupo", "Titular", "Suplente", "Ayudante")):
        classes.write(head, col, label, kit.head)
    lessons = [("Martes", "17:00", "Mini", "Lucía", "Marta", "Irene"), ("Martes", "17:00", "Base 1 y 2", "Marta", "Lucía", ""), ("Jueves", "17:00", "Mini", "Lucía", "", "Irene")]
    for index in range(30):
        for col in range(6):
            classes.write(top + index, col, lessons[index][col] if index < len(lessons) else "", kit.text)
    classes.conditional_format(top, 3, top + 29, 4, {"type": "formula", "criteria": f'=AND($C{top + 1}<>"",D{top + 1}="")', "format": kit.alert})
    classes.set_column(0, 1, 12)
    classes.set_column(2, 5, 20)
    classes.freeze_panes(top, 0)

    people = kit.sheet(
        "Personas", "Quién trata con las gimnastas",
        "Todas las personas, cobren o no. Escribe la fecha de su certificado de delitos de naturaleza sexual. Guarda esta hoja solo para la dirección.", 5,
    )
    for col, label in enumerate(("Nombre", "Qué hace", "Titulación", "Fecha del certificado", "Pedir otro a partir de", "Estado")):
        people.write(head, col, label, kit.head)
    team = [("Lucía Ortega", "Entrenadora", "Nivel II", date(2026, 9, 2)), ("Marta Gil", "Entrenadora", "Nivel I", date(2026, 9, 4)), ("Irene Soto", "Ayuda los martes", "", None)]
    for index in range(30):
        row = top + index
        name, job, title, checked = team[index] if index < len(team) else ("", "", "", None)
        for col, value in enumerate((name, job, title)):
            people.write(row, col, value, kit.text)
        people.write_datetime(row, 3, datetime.combine(checked, datetime.min.time()), kit.date) if checked else people.write_blank(row, 3, None, kit.date)
        renew = datetime(checked.year + 1, checked.month, checked.day) if checked else None
        serial = (renew - datetime(1899, 12, 30)).days if renew else EMPTY
        who, when, again = (cell(row, col, col_abs=True) for col in (0, 3, 4))
        people.write_formula(row, 4, f'=IF({when}="","",EDATE({when},12))', kit.date, serial)
        state = EMPTY if not name else "Al día" if checked else "Falta"
        people.write_formula(row, 5, f'=IF({who}="","",IF({when}="","Falta",IF({again}<=TODAY(),"Pedir otro","Al día")))', kit.bold, state)
    state_cell = cell(top, 5, col_abs=True)
    people.conditional_format(top, 5, top + 29, 5, {
        "type": "formula", "criteria": f'=OR({state_cell}="Falta",{state_cell}="Pedir otro")', "format": kit.alert,
    })
    people.set_column(0, 2, 22)
    people.set_column(3, 5, 17)
    people.set_row(head, 32)
    people.freeze_panes(top, 1)
    kit.help([
        "1. «Aparatos y horas»: cambia la lista de la derecha por tus aparatos y di cuántos grupos caben a la vez en cada uno.",
        "2. Pon tus grupos arriba y elige qué hace cada uno en cada bloque. Duplica la hoja para cada día.",
        "3. «Clases»: una fila por clase, con titular y suplente.",
        "4. «Personas»: la ley pide el certificado a quien trata de forma habitual con menores, también a voluntarias. No fija cada cuánto se renueva: aquí hemos puesto un año y puedes cambiarlo.",
    ])
    kit.close()


ROSTER_COLUMNS = [
    "Nombre", "Apellidos", "Fecha de nacimiento", "Grupo", "Nombre del tutor", "Apellidos del tutor",
    "Email del tutor", "Teléfono del tutor", "Parentesco",
]


def roster():
    """Read as it is by /owner/athletes/import: headings in the first row of the first sheet."""
    kit = Book("lista-gimnastas.xlsx", "Lista de gimnastas")
    sheet = kit.book.add_worksheet("Gimnastas")
    text = kit.format(num_format="@")
    birth = kit.format(num_format="dd/mm/yyyy", align="left")
    for col, label in enumerate(ROSTER_COLUMNS):
        sheet.write(0, col, label, kit.head)
    examples = [
        ("Alma", "Vidal Ruiz", date(2018, 3, 14), "Base 1", "Pilar", "Ruiz Soto", "pilar@ejemplo.es", "600000001", "Madre"),
        ("Noa", "Vidal Ruiz", date(2020, 11, 2), "Mini", "Pilar", "Ruiz Soto", "pilar@ejemplo.es", "600000001", "Madre"),
        ("Aitana", "Rey Campos", date(2016, 6, 30), "Base 3", "Marcos", "Rey Lara", "marcos@ejemplo.es", "600000002", "Padre"),
    ]
    for row, example in enumerate(examples, start=1):
        for col, value in enumerate(example):
            if isinstance(value, date):
                sheet.write_datetime(row, col, datetime.combine(value, datetime.min.time()), birth)
            else:
                sheet.write_string(row, col, value, text)
    sheet.set_column(0, 1, 18, text)
    sheet.set_column(2, 2, 20, birth)
    sheet.set_column(3, 8, 22, text)
    sheet.set_row(0, 24)
    sheet.freeze_panes(1, 0)
    kit.help([
        "1. Borra las tres filas de ejemplo y pega tus datos debajo de los títulos, sin cambiar los títulos.",
        "2. Una fila por gimnasta. Solo el nombre y los apellidos son obligatorios.",
        "3. Escribe el nombre de cada grupo siempre igual: «Base 1» y «base1» son dos grupos distintos.",
        "4. No añadas DNI, notas médicas ni datos bancarios.",
        "5. Guarda una copia de tu archivo antiguo antes de empezar.",
    ])
    kit.close()


class Page:
    """A Word page with the few styles both documents share."""

    def __init__(self, title: str):
        self.doc = Document()
        self.doc.core_properties.title = title
        self.doc.core_properties.author = "Zaltyko"
        self.doc.core_properties.created = self.doc.core_properties.modified = STAMP
        self.doc.core_properties.language = "es-ES"
        section = self.doc.sections[0]
        section.page_width, section.page_height = Cm(21), Cm(29.7)
        section.left_margin = section.right_margin = Cm(2)
        section.top_margin = section.bottom_margin = Cm(1.8)
        for name, size in (("Normal", 11), ("Title", 22), ("Heading 1", 14)):
            style = self.doc.styles[name]
            style.font.name, style.font.size = "Arial", Pt(size)
            style.font.color.rgb = RGBColor(0x16, 0x1A, 0x3A)
            fonts = style.element.get_or_add_rPr().get_or_add_rFonts()
            for theme in ("asciiTheme", "hAnsiTheme", "eastAsiaTheme", "cstheme"):
                fonts.attrib.pop(f"{{http://schemas.openxmlformats.org/wordprocessingml/2006/main}}{theme}", None)
        self.doc.styles["Normal"].paragraph_format.space_after = Pt(6)
        self.doc.add_heading(title, 0)
        footer = section.footer.paragraphs[0].add_run(CREDIT)
        footer.font.size = Pt(8)

    def write(self, text: str, style: str | None = None):
        """«[[...]]» is what the club has to fill in: it goes in yellow."""
        paragraph = self.doc.add_paragraph(style=style)
        for index, part in enumerate(text.replace("]]", "[[").split("[[")):
            run = paragraph.add_run(part)
            if index % 2:
                run.font.highlight_color = WD_COLOR_INDEX.YELLOW
        return paragraph

    def table(self, head: list[str], rows: list[list[str]], widths: list[float]):
        table = self.doc.add_table(rows=1, cols=len(head), style="Table Grid")
        table.autofit = False
        for column, width in zip(table.columns, widths):
            column.width = Cm(width)
        for target, label in zip(table.rows[0].cells, head):
            target.paragraphs[0].add_run(label).bold = True
        for row in rows:
            for target, value in zip(table.add_row().cells, row):
                target.text = value
        for row in table.rows:
            for target, width in zip(row.cells, widths):
                target.width = Cm(width)
                target.paragraphs[0].paragraph_format.space_after = Pt(3)
        self.doc.add_paragraph()

    def save(self, name: str):
        self.doc.save(OUT / name)


def image_consent():
    page = Page("Permiso para fotos y vídeos")
    # One sheet, both sides of the signature together: smaller than the other documents.
    normal = page.doc.styles["Normal"]
    normal.font.size, normal.paragraph_format.space_after = Pt(10.5), Pt(4)
    normal.paragraph_format.line_spacing = 1
    page.doc.styles["Heading 1"].paragraph_format.space_before = Pt(8)
    page.doc.sections[0].top_margin = page.doc.sections[0].bottom_margin = Cm(1.5)
    page.write("[[Antes de usarla: rellena lo amarillo, borra los usos que tu club no haga y esta línea. Es un modelo general: enséñaselo a tu asesoría.]]")
    page.write("Club: [[nombre completo]]. NIF: [[NIF]]. Correo: [[correo del club]]. [[Delegado de protección de datos: su correo. Si tu club no tiene, borra esta frase.]]")
    page.write("Gimnasta: ______________________________   Fecha de nacimiento: ___ / ___ / _____")
    page.doc.add_heading("Para qué nos das permiso", 1)
    page.write("Marca sí o no en cada línea. Puedes decir que no a todas: la gimnasta entrena y compite exactamente igual.")
    page.table(
        ["Uso", "Sí", "No"],
        [[use, "☐", "☐"] for use in (
            "Compartirlas en el grupo privado de las familias de su grupo",
            "Publicarlas en la web del club",
            "Publicarlas en las redes sociales del club (escribe cuáles: ____________________)",
            "Usarlas en carteles y folletos del club",
            "Enviarlas a la prensa cuando haya una competición",
            "Grabarla en el entrenamiento para corregir la técnica, sin publicarlo",
        )],
        [13.4, 1.8, 1.8],
    )
    page.doc.add_heading("Qué hacemos con ellas", 1)
    for line in (
        "Quién las guarda: el club, con los datos de arriba. Solo las usa para lo que hayas marcado con un sí.",
        "Por qué puede hacerlo: porque nos das este permiso. No hay otro motivo.",
        "Hasta cuándo: hasta que lo retires o, como tarde, hasta el [[31 de agosto de 2027, o el día que elijas]].",
        "Quién más las ve, según lo que marques: en el grupo, las demás familias; en la web, las redes y los carteles, cualquier persona; en la prensa, el medio que las reciba. También las empresas que usamos para guardarlas o enviarlas: [[nombres]].",
        "Fuera de la Unión Europea: [[qué empresa las guarda fuera y con qué garantía, o borra esta línea]].",
        "Cómo retirarlo: escribe a [[correo del club]] cuando quieras, sin dar motivos. Dejaremos de usarlas y las quitaremos de donde podamos. Lo publicado antes de que lo retires sigue siendo legal.",
        "Tus derechos: puedes pedir ver, corregir o borrar los datos, limitar su uso, oponerte a él o llevártelos en ese mismo correo. Si crees que no lo hemos hecho bien, puedes reclamar ante la Agencia Española de Protección de Datos (www.aepd.es).",
    ):
        page.write(line, "List Bullet")
    signature = len(page.doc.paragraphs)
    page.doc.add_heading("Firma", 1)
    page.write("Si tiene menos de 14 años, firman su madre y su padre, o las dos personas que tengan la patria potestad o la tutela. Si tiene 14 o más, firma ella.")
    page.write("[[Si la gimnasta no tiene madurez suficiente, la familia debe avisar a la Fiscalía antes de que uses su imagen. Consúltalo con tu asesoría y borra esta línea.]]")
    page.write("Fecha: ____ / ____ / ______")
    page.write("Gimnasta (14 años o más): ______________________________   Firma: __________________")
    page.write("Madre, padre o tutor/a 1: ______________________________   Firma: __________________")
    page.write("Madre, padre o tutor/a 2: ______________________________   Firma: __________________")
    page.write("☐  Firmo sin otra persona porque soy la única con la patria potestad o la tutela.")
    # If a club writes long answers above, the signatures move to the next page as one block.
    for paragraph in page.doc.paragraphs[signature:-1]:
        paragraph.paragraph_format.keep_with_next = True
        if "Firma: ___" in paragraph.text:
            paragraph.paragraph_format.space_before = Pt(12)
    page.save("autorizacion-imagen.docx")


SEASON = [
    ("Enero y febrero: licencias y objetivos", [
        "Si el club va a una liga, mirar sus plazos: son anteriores a todos los demás.",
        "Renovar las licencias de quien compite. La nacional caducó el 31 de diciembre.",
        "Mirar la categoría 2027 de cada gimnasta: zaltyko.com/recursos/categorias-2027",
        "Escribir la competición principal de cada grupo.",
        "Pedir a la federación autonómica sus fechas de licencia y de inscripción.",
    ]),
    ("Marzo a mayo: ensayar y apuntar", [
        "Hacer un control interno por grupo, con tiempo y puntuación.",
        "Cerrar las inscripciones y guardar cada justificante.",
        "Reservar transporte y alojamiento cuando la fecha sea definitiva.",
        "Hablar con las familias de quien viene cada vez menos.",
    ]),
    ("Junio y julio: competir y cerrar", [
        "Decir a cada familia si su gimnasta cambia de nivel.",
        "Preguntar a las familias: qué ha ido bien, qué cambiaríais, si seguís.",
        "Abrir la preinscripción del curso siguiente.",
        "Revisar el material y apuntar lo que hay que cambiar en agosto.",
    ]),
    ("Agosto: montar los grupos", [
        "Repartir horas y aparatos antes de llenar los grupos.",
        "Asignar titular y suplente a cada clase.",
        "Escribir las cuotas, el día de pago y las bajas en una hoja para las familias.",
        "Pedir el certificado de delitos sexuales a quien trate con menores.",
        "Nombrar a la delegada o al delegado de protección.",
    ]),
    ("Septiembre: arrancar", [
        "Reunir a las familias: horario, cuotas, normas y a quién escribir.",
        "Recoger el permiso de fotos en una hoja aparte de la inscripción.",
        "Hacer un simulacro: botiquín, quién llama al 112, quién se queda con el grupo.",
        "Pasar lista desde el primer día.",
    ]),
    ("Octubre a diciembre: segunda vuelta", [
        "Rítmica: licencias e inscripción de conjuntos de base y de la Copa Base.",
        "Presentar el calendario de enero a junio antes de Navidad.",
        "Avisar a las familias de que toca renovar la licencia.",
    ]),
    ("Cada mes, el mismo día", [
        "¿Quién ha dejado de venir?",
        "¿Quién debe una cuota?",
        "¿Qué fecha de papeles o de competición cae en los próximos 45 días?",
    ]),
]

# Calendar of the RFEG (provisional, read on 2026-12-24). The licence column is
# the entry date minus 15 days; tests/seo/club-kit.test.ts checks the sums.
RFEG_DATES = [
    ["Nacional Base Individual (rítmica)", "1 de marzo", "16 de marzo", "13 a 18 de abril"],
    ["Copa Base de Conjuntos (rítmica)", "17 de marzo", "1 de abril", "29 de abril a 2 de mayo"],
    ["Nacional Base (artística femenina)", "4 de mayo", "19 de mayo", "21 a 27 de junio"],
    ["Campeonato de España Individual (rítmica)", "10 de mayo", "25 de mayo", "16 a 20 de junio"],
    ["Campeonato de España Individual (artística) y Nacional Base (masculina)", "31 de mayo", "15 de junio", "15 a 19 de julio"],
    ["Nacional Base de Conjuntos (rítmica)", "4 de octubre", "19 de octubre", "18 a 21 de noviembre"],
    ["Campeonato de España de Conjuntos y Copa Base Individual (rítmica)", "25 de octubre", "9 de noviembre", "8 a 12 de diciembre"],
]


def season():
    page = Page("Lista de la temporada 2027")
    page.write("Quita lo que no te sirva, añade lo tuyo y cuélgala donde la veáis.")
    for title, items in SEASON:
        page.doc.add_heading(title, 1)
        for item in items:
            page.write(f"☐  {item}").paragraph_format.space_after = Pt(3)
    page.doc.add_heading("Fechas de la RFEG para 2027", 1)
    page.write(
        "Del calendario nacional provisional, leído el 24 de diciembre de 2026. Compruébalas en rfegimnasia.es. "
        "Son las más habituales, no todas. Tu federación autonómica pedirá los datos antes."
    )
    page.table(["Competición", "Licencia, como tarde", "Inscripción", "Se compite"], RFEG_DATES, [7, 3.3, 3.2, 3.5])
    page.save("checklist-temporada-2027.docx")


if __name__ == "__main__":
    OUT.mkdir(parents=True, exist_ok=True)
    for build in (attendance, fees, groups, roster, image_consent, season):
        build()
    print(*sorted(path.name for path in OUT.iterdir()), sep="\n")
