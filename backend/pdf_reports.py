"""PDF rendering for database-backed daily operations reports."""
from datetime import date
from html import escape
from io import BytesIO

from reportlab.lib import colors
from reportlab.lib.enums import TA_LEFT
from reportlab.lib.pagesizes import A4, landscape
from reportlab.lib.styles import ParagraphStyle, getSampleStyleSheet
from reportlab.lib.units import mm
from reportlab.platypus import (
    LongTable,
    Paragraph,
    SimpleDocTemplate,
    Spacer,
    Table,
    TableStyle,
)

from db import parse_ts
from reporting import IST, daily_report_data

GREEN = colors.HexColor("#17633a")
PALE_GREEN = colors.HexColor("#eaf4ed")
INK = colors.HexColor("#233128")
MUTED = colors.HexColor("#64736a")
LINE = colors.HexColor("#dce5de")


def _paragraph(value: object, style: ParagraphStyle) -> Paragraph:
    return Paragraph(escape(str(value)).replace("\n", "<br/>"), style)


def _page_chrome(canvas, document) -> None:
    canvas.saveState()
    width, _ = landscape(A4)
    canvas.setStrokeColor(LINE)
    canvas.line(document.leftMargin, 13 * mm, width - document.rightMargin, 13 * mm)
    canvas.setFont("Helvetica", 8)
    canvas.setFillColor(MUTED)
    canvas.drawString(document.leftMargin, 8 * mm, "BhojanChain · Daily operations report · Data from completed records")
    canvas.drawRightString(width - document.rightMargin, 8 * mm, f"Page {document.page}")
    canvas.restoreState()


def render_daily_report_pdf(report_date: date) -> bytes:
    data = daily_report_data(report_date)
    report = data["summary"]
    styles = getSampleStyleSheet()
    styles.add(ParagraphStyle(
        name="ReportTitle", parent=styles["Title"], fontName="Helvetica-Bold",
        fontSize=21, leading=25, textColor=GREEN, alignment=TA_LEFT, spaceAfter=4,
    ))
    styles.add(ParagraphStyle(
        name="ReportSubtitle", parent=styles["Normal"], fontSize=9,
        leading=13, textColor=MUTED, spaceAfter=12,
    ))
    styles.add(ParagraphStyle(
        name="ReportSection", parent=styles["Heading2"], fontSize=12,
        leading=15, textColor=GREEN, spaceBefore=12, spaceAfter=6,
    ))
    styles.add(ParagraphStyle(
        name="ReportCell", parent=styles["BodyText"], fontSize=8,
        leading=10, textColor=INK, splitLongWords=True,
    ))
    styles.add(ParagraphStyle(
        name="ReportHeader", parent=styles["ReportCell"], fontName="Helvetica-Bold",
        textColor=colors.white,
    ))
    styles.add(ParagraphStyle(
        name="ReportNote", parent=styles["ReportCell"], fontSize=8,
        leading=11, textColor=MUTED,
    ))

    buffer = BytesIO()
    document = SimpleDocTemplate(
        buffer, pagesize=landscape(A4), rightMargin=16 * mm, leftMargin=16 * mm,
        topMargin=15 * mm, bottomMargin=20 * mm,
        title=f"BhojanChain daily report {report_date.isoformat()}",
        author="BhojanChain",
    )
    story = [
        _paragraph("BhojanChain daily report", styles["ReportTitle"]),
        _paragraph(
            f"Report date: {report_date.isoformat()} (Asia/Kolkata) · "
            f"Generated: {parse_ts(report['generated_at']).astimezone(IST).strftime('%Y-%m-%d %H:%M %Z')}",
            styles["ReportSubtitle"],
        ),
        _paragraph("Daily activity", styles["ReportSection"]),
    ]
    summary_rows = [
        ["Metric", "Actual count", "Metric", "Actual count"],
        ["New accounts", str(report["new_accounts"]), "New listings", str(report["new_listings"])],
        ["Reservations created", str(report["reservations"]), "Marked picked up", str(report["picked_up"])],
        ["Cancelled reservations", str(report["cancelled"]), "Completed pickups", str(len(data["completed_pickups"]))],
    ]
    summary_table = Table(
        [[_paragraph(cell, styles["ReportHeader"] if row_index == 0 else styles["ReportCell"])
          for cell in row] for row_index, row in enumerate(summary_rows)],
        colWidths=[48 * mm, 28 * mm, 48 * mm, 28 * mm],
        hAlign="LEFT",
    )
    summary_table.setStyle(TableStyle([
        ("BACKGROUND", (0, 0), (-1, 0), GREEN),
        ("BACKGROUND", (0, 1), (-1, -1), colors.white),
        ("BACKGROUND", (0, 1), (0, -1), PALE_GREEN),
        ("BACKGROUND", (2, 1), (2, -1), PALE_GREEN),
        ("GRID", (0, 0), (-1, -1), 0.4, LINE),
        ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
        ("LEFTPADDING", (0, 0), (-1, -1), 8),
        ("RIGHTPADDING", (0, 0), (-1, -1), 8),
        ("TOPPADDING", (0, 0), (-1, -1), 7),
        ("BOTTOMPADDING", (0, 0), (-1, -1), 7),
    ]))
    story.append(summary_table)
    story.append(_paragraph("Completed food rescued", styles["ReportSection"]))
    if data["rescued_quantity_by_unit"]:
        quantities = [
            [_paragraph("Unit", styles["ReportHeader"]),
             _paragraph("Quantity from completed pickups", styles["ReportHeader"])]
        ] + [
            [_paragraph(item["unit"], styles["ReportCell"]),
             _paragraph(f'{item["quantity"]:g}', styles["ReportCell"])]
            for item in data["rescued_quantity_by_unit"]
        ]
        quantity_table = Table(quantities, colWidths=[55 * mm, 75 * mm], hAlign="LEFT")
        quantity_table.setStyle(TableStyle([
            ("BACKGROUND", (0, 0), (-1, 0), GREEN),
            ("GRID", (0, 0), (-1, -1), 0.4, LINE),
            ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
            ("LEFTPADDING", (0, 0), (-1, -1), 8),
            ("TOPPADDING", (0, 0), (-1, -1), 6),
            ("BOTTOMPADDING", (0, 0), (-1, -1), 6),
        ]))
        story.append(quantity_table)
    else:
        story.append(_paragraph("No completed pickups were recorded for this date.", styles["ReportNote"]))

    story.append(_paragraph("Completed pickup details", styles["ReportSection"]))
    if data["completed_pickups"]:
        headers = ["Food", "Quantity", "Donor", "Receiver", "Completed (IST)"]
        rows = [[_paragraph(value, styles["ReportHeader"]) for value in headers]]
        for pickup in data["completed_pickups"]:
            completed_at = parse_ts(pickup["completed_at"]).astimezone(IST).strftime("%Y-%m-%d %H:%M")
            rows.append([
                _paragraph(pickup["food"], styles["ReportCell"]),
                _paragraph(f'{pickup["quantity"]:g} {pickup["unit"]}', styles["ReportCell"]),
                _paragraph(pickup["donor"], styles["ReportCell"]),
                _paragraph(pickup["receiver"], styles["ReportCell"]),
                _paragraph(completed_at, styles["ReportCell"]),
            ])
        pickup_table = LongTable(
            rows, colWidths=[54 * mm, 31 * mm, 48 * mm, 48 * mm, 43 * mm],
            repeatRows=1, hAlign="LEFT",
        )
        pickup_table.setStyle(TableStyle([
            ("BACKGROUND", (0, 0), (-1, 0), GREEN),
            ("ROWBACKGROUNDS", (0, 1), (-1, -1), [colors.white, PALE_GREEN]),
            ("GRID", (0, 0), (-1, -1), 0.4, LINE),
            ("VALIGN", (0, 0), (-1, -1), "TOP"),
            ("LEFTPADDING", (0, 0), (-1, -1), 6),
            ("RIGHTPADDING", (0, 0), (-1, -1), 6),
            ("TOPPADDING", (0, 0), (-1, -1), 6),
            ("BOTTOMPADDING", (0, 0), (-1, -1), 6),
        ]))
        story.append(pickup_table)
    else:
        story.append(_paragraph("No completed pickup details for this date.", styles["ReportNote"]))

    story.extend([
        Spacer(1, 10),
        _paragraph(
            "Counts are calculated from BhojanChain database timestamps in India time. "
            "Rescued quantities include completed pickups only and remain in their recorded units. "
            "This operational report is not a food-safety certification.",
            styles["ReportNote"],
        ),
    ])
    document.build(story, onFirstPage=_page_chrome, onLaterPages=_page_chrome)
    return buffer.getvalue()
