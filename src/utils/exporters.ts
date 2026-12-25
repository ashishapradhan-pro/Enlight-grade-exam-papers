import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import type {
  ClassSummaryStats,
  GradedStudentReport,
  GradingSession,
} from '../types';
import {
  formatDateReadable,
  formatPercent,
  formatScore,
  getGradeFromPercentage,
  GRADE_SCALE,
  slugifyFilename,
} from './grading';

const LOGO_PATH = '/assets/aistudio/ENLIGHT_logo_500_X_500_c36d7e1c.png';
let cachedLogoDataUrl: string | null | undefined;

async function getLogoDataUrl(): Promise<string | null> {
  if (cachedLogoDataUrl !== undefined) return cachedLogoDataUrl;
  try {
    const res = await fetch(LOGO_PATH);
    if (!res.ok) {
      cachedLogoDataUrl = null;
      return null;
    }
    const blob = await res.blob();
    const dataUrl = await new Promise<string | null>((resolve) => {
      const reader = new FileReader();
      reader.onload = () => resolve(typeof reader.result === 'string' ? reader.result : null);
      reader.onerror = () => resolve(null);
      reader.readAsDataURL(blob);
    });
    cachedLogoDataUrl = dataUrl;
    return dataUrl;
  } catch {
    cachedLogoDataUrl = null;
    return null;
  }
}

function triggerDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function escapeHtml(text: string): string {
  return String(text ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function csvCell(value: string | number): string {
  const str = String(value ?? '');
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function downloadCsvReport(session: GradingSession, stats: ClassSummaryStats): void {
  const qHeaders = session.rubric.questions.map((q) => `${q.number} (/${formatScore(q.maxMarks)})`);
  const header = [
    'Rank',
    'Student Name',
    'Score',
    'Max Marks',
    'Percentage',
    'Grade',
    'Classification',
    'Correct',
    'Partial',
    'Needs Correction',
    'Unanswered',
    ...qHeaders,
    'Summary Remark',
  ];

  const rows = stats.ranked.map((entry) => {
    const gradeBand = getGradeFromPercentage(entry.report.percentage);
    const qScores = session.rubric.questions.map((rq) => {
      const found = entry.report.questions.find((q) => q.questionId === rq.id);
      return found ? formatScore(found.awardedMarks) : '0';
    });
    return [
      entry.isTied ? `=${entry.rank}` : String(entry.rank),
      entry.report.studentName,
      formatScore(entry.report.totalAwarded),
      formatScore(entry.report.totalPossible),
      `${entry.report.percentage.toFixed(1)}%`,
      `Grade ${gradeBand.grade}`,
      gradeBand.division,
      entry.correctCount,
      entry.partialCount,
      entry.incorrectCount,
      entry.unansweredCount,
      ...qScores,
      entry.report.summaryRemark,
    ];
  });

  const csv = [header, ...rows].map((row) => row.map(csvCell).join(',')).join('\r\n');
  triggerDownload(
    new Blob([csv], { type: 'text/csv;charset=utf-8;' }),
    `${slugifyFilename(session.examTitle)}-gradebook.csv`,
  );
}

export function downloadMarkdownReport(session: GradingSession, stats: ClassSummaryStats): void {
  const lines: string[] = [];
  lines.push(`# ${session.examTitle}`);
  lines.push(
    `**Subject:** ${session.subject} · **Evaluated:** ${formatDateReadable(session.createdAt)} · **Grading Policy:** ${session.strictness[0].toUpperCase() + session.strictness.slice(1)} · **Total Marks:** ${formatScore(stats.totalPossible)}`,
  );
  lines.push('');
  lines.push('## Executive Summary');
  lines.push('');
  lines.push(`- **Students Graded:** ${stats.studentCount}`);
  lines.push(`- **Class Average:** ${formatScore(stats.averageScore)} / ${formatScore(stats.totalPossible)} (${formatPercent(stats.averagePct)})`);
  lines.push(`- **Median Score:** ${formatPercent(stats.medianPct)}`);
  lines.push(`- **Highest Score:** ${formatScore(stats.highestScore)} / ${formatScore(stats.totalPossible)} (${formatPercent(stats.highestPct)})`);
  lines.push(`- **Pass Rate (≥ 35%):** ${formatPercent(stats.passRatePct)}`);
  lines.push('');
  lines.push('### Percentage-Based Grading Scale');
  lines.push('');
  for (const band of GRADE_SCALE) {
    lines.push(`- **${band.range}** – Grade ${band.grade} / ${band.division} (${band.description})`);
  }
  lines.push('');
  lines.push('## Class Leaderboard');
  lines.push('');
  lines.push('| Rank | Student | Score | Percentage | Grade | Correct | Partial | Needs Correction |');
  lines.push('| :--- | :--- | ---: | ---: | :--- | ---: | ---: | ---: |');
  for (const entry of stats.ranked) {
    const gradeBand = getGradeFromPercentage(entry.report.percentage);
    lines.push(
      `| ${entry.isTied ? `=${entry.rank}` : entry.rank} | ${entry.report.studentName} | ${formatScore(entry.report.totalAwarded)} / ${formatScore(entry.report.totalPossible)} | ${formatPercent(entry.report.percentage)} | Grade ${gradeBand.grade} (${gradeBand.division}) | ${entry.correctCount} | ${entry.partialCount} | ${entry.incorrectCount} |`,
    );
  }
  lines.push('');
  lines.push('## Question-by-Question Analysis');
  lines.push('');
  lines.push('| Question | Max Marks | Class Avg | Accuracy | Full Credit | Partial | Incorrect |');
  lines.push('| :--- | ---: | ---: | ---: | ---: | ---: | ---: |');
  for (const qm of stats.questionMetrics) {
    lines.push(
      `| ${qm.questionNumber} | ${formatScore(qm.maxMarks)} | ${formatScore(qm.averageScore)} | ${formatPercent(qm.averagePct)} | ${qm.fullCreditCount} | ${qm.partialCount} | ${qm.incorrectCount + qm.unansweredCount} |`,
    );
  }
  lines.push('');
  lines.push('## Individual Student Evaluations');
  lines.push('');
  for (const entry of stats.ranked) {
    const r = entry.report;
    const gradeBand = getGradeFromPercentage(r.percentage);
    lines.push(`### ${entry.rank}. ${r.studentName} — ${formatScore(r.totalAwarded)} / ${formatScore(r.totalPossible)} (${formatPercent(r.percentage)} · Grade ${gradeBand.grade} / ${gradeBand.division})`);
    lines.push('');
    lines.push(r.summaryRemark);
    lines.push('');
    if (r.strengths.length > 0) {
      lines.push('**Strengths:**');
      r.strengths.forEach((s) => lines.push(`- ${s}`));
      lines.push('');
    }
    if (r.areasToImprove.length > 0) {
      lines.push('**Areas to Improve:**');
      r.areasToImprove.forEach((a) => lines.push(`- ${a}`));
      lines.push('');
    }
    for (const q of r.questions) {
      const statusLabel =
        q.status === 'correct'
          ? 'Correct'
          : q.status === 'partial'
            ? 'Partial'
            : q.status === 'unanswered'
              ? 'Unanswered'
              : 'Needs Correction';
      lines.push(`#### ${q.questionNumber} — ${formatScore(q.awardedMarks)} / ${formatScore(q.maxMarks)} (${statusLabel})`);
      lines.push(`> ${q.questionPrompt}`);
      lines.push('');
      lines.push(`**Student Response:** ${q.studentAnswerTranscript || '_No answer provided._'}`);
      lines.push('');
      lines.push(`**Teacher Feedback:** ${q.teacherFeedback}`);
      if (q.corrections.length > 0) {
        lines.push('');
        lines.push('**Corrections:**');
        q.corrections.forEach((c) => lines.push(`- ${c}`));
      }
      if (q.modelAnswer) {
        lines.push('');
        lines.push(`**Model Answer:** ${q.modelAnswer}`);
      }
      lines.push('');
    }
    lines.push('---');
    lines.push('');
  }

  triggerDownload(
    new Blob([lines.join('\n')], { type: 'text/markdown;charset=utf-8;' }),
    `${slugifyFilename(session.examTitle)}-documentation.md`,
  );
}

export async function downloadHtmlReport(
  session: GradingSession,
  stats: ClassSummaryStats,
  singleStudent?: GradedStudentReport,
): Promise<void> {
  const logoDataUrl = await getLogoDataUrl();
  const entries = singleStudent
    ? stats.ranked.filter((e) => e.report.submissionId === singleStudent.submissionId)
    : stats.ranked;

  const title = singleStudent
    ? `${session.examTitle} — ${singleStudent.studentName}`
    : `${session.examTitle} — Grading Documentation`;

  const statusBadgeStyle = (status: string) => {
    if (status === 'correct') return 'color:#166534;background:#F0F9F3;border:1px solid #C4E3CD;';
    if (status === 'partial') return 'color:#92400E;background:#FDF8EC;border:1px solid #ECD6A4;';
    if (status === 'unanswered') return 'color:#52525B;background:#F4F4F5;border:1px solid #E4E4E7;';
    return 'color:#991B1B;background:#FDF2F2;border:1px solid #ECC5C5;';
  };

  const statusText = (status: string) => {
    if (status === 'correct') return 'Correct';
    if (status === 'partial') return 'Partial';
    if (status === 'unanswered') return 'Unanswered';
    return 'Needs Correction';
  };

  const leaderboardHtml = singleStudent
    ? ''
    : `
      <section id="leaderboard" class="section">
        <h2>02. Class Leaderboard</h2>
        <p class="meta" style="margin-bottom:14px;">Percentage-based grades: 75%+ Grade A (Distinction) · 60–74% Grade B (First Class) · 45–59% Grade C (Second Class) · 35–44% Grade D (Pass Class) · Below 35% Grade E (Fail).</p>
        <table>
          <thead>
            <tr>
              <th>Rank</th>
              <th>Student</th>
              <th class="num">Score</th>
              <th class="num">Percent</th>
              <th>Grade</th>
              <th class="num">Correct</th>
              <th class="num">Partial</th>
              <th class="num">Missed</th>
            </tr>
          </thead>
          <tbody>
            ${stats.ranked
              .map((entry) => {
                const gradeBand = getGradeFromPercentage(entry.report.percentage);
                return `
              <tr>
                <td class="mono">${entry.isTied ? `=${entry.rank}` : entry.rank}</td>
                <td><a href="#student-${escapeHtml(entry.report.submissionId)}">${escapeHtml(entry.report.studentName)}</a></td>
                <td class="num mono">${formatScore(entry.report.totalAwarded)} / ${formatScore(entry.report.totalPossible)}</td>
                <td class="num mono">${formatPercent(entry.report.percentage)}</td>
                <td><strong>Grade ${gradeBand.grade}</strong> <span style="color:#71717A;font-size:12px;">(${gradeBand.division})</span></td>
                <td class="num mono">${entry.correctCount}</td>
                <td class="num mono">${entry.partialCount}</td>
                <td class="num mono">${entry.incorrectCount + entry.unansweredCount}</td>
              </tr>`;
              })
              .join('')}
          </tbody>
        </table>
      </section>
      <section id="analysis" class="section">
        <h2>03. Question Analysis</h2>
        <table>
          <thead>
            <tr>
              <th>Question</th>
              <th>Prompt Summary</th>
              <th class="num">Avg Score</th>
              <th class="num">Accuracy</th>
              <th class="num">Full Credit</th>
            </tr>
          </thead>
          <tbody>
            ${stats.questionMetrics
              .map(
                (qm) => `
              <tr>
                <td class="mono">${escapeHtml(qm.questionNumber)}</td>
                <td>${escapeHtml(qm.prompt.slice(0, 120))}${qm.prompt.length > 120 ? '...' : ''}</td>
                <td class="num mono">${formatScore(qm.averageScore)} / ${formatScore(qm.maxMarks)}</td>
                <td class="num mono">${formatPercent(qm.averagePct)}</td>
                <td class="num mono">${qm.fullCreditCount} / ${stats.studentCount}</td>
              </tr>`,
              )
              .join('')}
          </tbody>
        </table>
      </section>`;

  const studentsHtml = entries
    .map((entry) => {
      const r = entry.report;
      const gradeBand = getGradeFromPercentage(r.percentage);
      return `
      <section id="student-${escapeHtml(r.submissionId)}" class="section student-sheet">
        <div class="student-header">
          <div>
            <p class="meta">Rank ${entry.isTied ? `=${entry.rank}` : entry.rank} of ${stats.studentCount} · ${escapeHtml(r.sourceFileNames.join(', '))}</p>
            <h2>${escapeHtml(r.studentName)}</h2>
          </div>
          <div class="score-box">
            <div class="score-main mono">${formatScore(r.totalAwarded)} <span>/ ${formatScore(r.totalPossible)}</span></div>
            <div class="score-sub mono">${formatPercent(r.percentage)} · Grade ${gradeBand.grade} (${gradeBand.division})</div>
          </div>
        </div>
        <p class="remark">${escapeHtml(r.summaryRemark)}</p>
        <div class="two-col">
          <div>
            <h4>Strengths</h4>
            <ul>${r.strengths.map((s) => `<li>${escapeHtml(s)}</li>`).join('') || '<li>Noted in individual responses below.</li>'}</ul>
          </div>
          <div>
            <h4>Areas to Improve</h4>
            <ul>${r.areasToImprove.map((a) => `<li>${escapeHtml(a)}</li>`).join('') || '<li>Keep up the strong work.</li>'}</ul>
          </div>
        </div>
        <h3>Question-by-Question Evaluation</h3>
        ${r.questions
          .map(
            (q) => `
          <article class="q-card">
            <div class="q-head">
              <div>
                <span class="mono q-num">${escapeHtml(q.questionNumber)}</span>
                <span class="q-status" style="${statusBadgeStyle(q.status)}">${statusText(q.status)}</span>
              </div>
              <div class="mono q-marks">${formatScore(q.awardedMarks)} / ${formatScore(q.maxMarks)}</div>
            </div>
            <p class="q-prompt">${escapeHtml(q.questionPrompt)}</p>
            <div class="q-block">
              <div class="q-label">Student Response</div>
              <p>${escapeHtml(q.studentAnswerTranscript || 'No response provided.')}</p>
            </div>
            <div class="q-block">
              <div class="q-label">Teacher Feedback</div>
              <p>${escapeHtml(q.teacherFeedback)}</p>
            </div>
            ${
              q.corrections.length > 0
                ? `<div class="q-block correction">
                    <div class="q-label">Corrections</div>
                    <ul>${q.corrections.map((c) => `<li>${escapeHtml(c)}</li>`).join('')}</ul>
                  </div>`
                : ''
            }
            ${
              q.modelAnswer
                ? `<div class="q-block model">
                    <div class="q-label">Model Answer</div>
                    <p>${escapeHtml(q.modelAnswer)}</p>
                  </div>`
                : ''
            }
          </article>`,
          )
          .join('')}
      </section>`;
    })
    .join('');

  const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
<title>${escapeHtml(title)}</title>
<style>
  @page { size: A4; margin: 16mm; }
  body { margin: 0; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; background: #F8F8F6; color: #18181B; line-height: 1.55; }
  .wrap { max-width: 960px; margin: 0 auto; padding: 40px 28px 64px; background: #FFFFFF; min-height: 100vh; border-left: 1px solid #E4E2DC; border-right: 1px solid #E4E2DC; }
  h1, h2, h3 { font-family: Georgia, "Times New Roman", serif; font-weight: 600; color: #18181B; margin: 0 0 12px; }
  h1 { font-size: 34px; line-height: 1.15; }
  h2 { font-size: 24px; border-bottom: 1px solid #E4E2DC; padding-bottom: 8px; margin-bottom: 16px; }
  h3 { font-size: 17px; margin-top: 24px; }
  h4 { font-size: 13px; text-transform: none; letter-spacing: 0.01em; color: #52525B; margin: 0 0 8px; }
  a { color: #1E3A8A; text-decoration: none; }
  a:hover { text-decoration: underline; }
  .mono { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-variant-numeric: tabular-nums; }
  .meta { font-size: 13px; color: #71717A; margin: 0 0 8px; }
  .masthead { padding-bottom: 24px; border-bottom: 1px solid #CFCCC3; margin-bottom: 32px; }
  .kpi-row { display: grid; grid-template-columns: repeat(4, 1fr); gap: 16px; margin-top: 24px; padding-top: 20px; border-top: 1px solid #E4E2DC; }
  .kpi-label { font-size: 12px; color: #71717A; }
  .kpi-val { font-size: 22px; font-weight: 600; margin-top: 4px; }
  .section { margin-bottom: 44px; }
  .student-sheet { page-break-before: always; padding-top: 8px; }
  .student-header { display: flex; justify-content: space-between; align-items: flex-end; gap: 16px; border-bottom: 1px solid #CFCCC3; padding-bottom: 14px; margin-bottom: 16px; }
  .student-header h2 { border: none; padding: 0; margin: 0; font-size: 26px; }
  .score-box { text-align: right; }
  .score-main { font-size: 26px; font-weight: 600; color: #1E3A8A; }
  .score-main span { font-size: 16px; color: #71717A; font-weight: 400; }
  .score-sub { font-size: 13px; color: #52525B; }
  .remark { font-size: 15px; color: #27272A; margin: 0 0 20px; }
  .two-col { display: grid; grid-template-columns: 1fr 1fr; gap: 24px; padding: 16px 0; border-top: 1px solid #E4E2DC; border-bottom: 1px solid #E4E2DC; }
  ul { margin: 0; padding-left: 18px; }
  li { margin-bottom: 4px; font-size: 14px; }
  table { width: 100%; border-collapse: collapse; font-size: 14px; }
  th, td { text-align: left; padding: 10px 8px; border-bottom: 1px solid #E4E2DC; }
  th { font-size: 12px; color: #71717A; font-weight: 600; }
  .num { text-align: right; }
  .center { text-align: center; }
  .q-card { border: 1px solid #E4E2DC; border-radius: 6px; padding: 16px 18px; margin-bottom: 16px; break-inside: avoid; }
  .q-head { display: flex; justify-content: space-between; align-items: center; margin-bottom: 8px; }
  .q-num { font-weight: 600; margin-right: 10px; }
  .q-status { font-size: 12px; font-weight: 600; padding: 2px 8px; border-radius: 4px; }
  .q-marks { font-weight: 600; }
  .q-prompt { font-weight: 500; margin: 0 0 12px; font-size: 14.5px; }
  .q-block { padding-top: 10px; margin-top: 10px; border-top: 1px solid #F2F1EC; font-size: 14px; }
  .q-block p { margin: 0; white-space: pre-wrap; }
  .q-label { font-size: 12px; font-weight: 600; color: #71717A; margin-bottom: 4px; }
  .q-block.correction { background: #FDF2F2; border: 1px solid #ECC5C5; border-radius: 4px; padding: 10px 12px; }
  .q-block.correction .q-label { color: #991B1B; }
  .q-block.model { background: #F4F6FA; border: 1px solid #DCE3F0; border-radius: 4px; padding: 10px 12px; }
  .q-block.model .q-label { color: #1E3A8A; }
  @media print { body { background: #fff; } .wrap { border: none; padding: 0; max-width: 100%; } }
</style>
</head>
<body>
  <div class="wrap">
    <header class="masthead">
      <div style="display:flex;align-items:center;gap:16px;margin-bottom:10px;">
        ${logoDataUrl ? `<img src="${logoDataUrl}" alt="Enlight logo" style="width:52px;height:52px;border-radius:9999px;object-fit:contain;flex-shrink:0;" />` : ''}
        <div>
          <p class="meta" style="margin-bottom:4px;">Enlight grade exam papers Assessment Documentation · ${escapeHtml(session.subject)} · ${formatDateReadable(session.createdAt)}</p>
          <h1 style="margin:0;">${escapeHtml(title)}</h1>
        </div>
      </div>
      <p class="meta">Grading policy: ${escapeHtml(session.strictness[0].toUpperCase() + session.strictness.slice(1))} · ${session.rubric.questions.length} questions · ${formatScore(stats.totalPossible)} total marks</p>
      ${
        singleStudent
          ? ''
          : `<div class="kpi-row">
              <div><div class="kpi-label">Students Graded</div><div class="kpi-val mono">${stats.studentCount}</div></div>
              <div><div class="kpi-label">Class Average</div><div class="kpi-val mono">${formatPercent(stats.averagePct)}</div></div>
              <div><div class="kpi-label">Highest Score</div><div class="kpi-val mono">${formatScore(stats.highestScore)} / ${formatScore(stats.totalPossible)}</div></div>
              <div><div class="kpi-label">Pass Rate (≥ 35%)</div><div class="kpi-val mono">${formatPercent(stats.passRatePct)}</div></div>
            </div>`
      }
    </header>
    ${leaderboardHtml}
    ${studentsHtml}
  </div>
</body>
</html>`;

  const suffix = singleStudent ? `-${slugifyFilename(singleStudent.studentName)}` : '-documentation';
  triggerDownload(
    new Blob([html], { type: 'text/html;charset=utf-8;' }),
    `${slugifyFilename(session.examTitle)}${suffix}.html`,
  );
}

export async function downloadPdfReport(
  session: GradingSession,
  stats: ClassSummaryStats,
  singleStudent?: GradedStudentReport,
): Promise<void> {
  const logoDataUrl = await getLogoDataUrl();
  const doc = new jsPDF({ unit: 'pt', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 44;
  const contentWidth = pageWidth - margin * 2;

  const ensureSpace = (currentY: number, needed: number): number => {
    if (currentY + needed > pageHeight - margin - 18) {
      doc.addPage();
      return margin;
    }
    return currentY;
  };

  const addFooterAllPages = () => {
    const totalPages = doc.getNumberOfPages();
    for (let i = 1; i <= totalPages; i++) {
      doc.setPage(i);
      doc.setDrawColor(228, 226, 220);
      doc.setLineWidth(0.5);
      doc.line(margin, pageHeight - 30, pageWidth - margin, pageHeight - 30);
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8.5);
      doc.setTextColor(113, 113, 122);
      doc.text(`${session.examTitle} · Enlight grade exam papers`, margin, pageHeight - 16);
      doc.text(`Page ${i} of ${totalPages}`, pageWidth - margin, pageHeight - 16, { align: 'right' });
    }
  };

  let y = margin;

  if (!singleStudent) {
    // Cover / Executive Summary Page
    const headerTextX = logoDataUrl ? margin + 54 : margin;
    const headerTextW = logoDataUrl ? contentWidth - 54 : contentWidth;
    if (logoDataUrl) {
      try {
        doc.addImage(logoDataUrl, 'PNG', margin, y - 6, 42, 42);
      } catch {
        // Ignore if logo fails to render into PDF
      }
    }
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9);
    doc.setTextColor(113, 113, 122);
    doc.text(
      `Enlight grade exam papers  ·  ${session.subject}  ·  ${formatDateReadable(session.createdAt)}`,
      headerTextX,
      y + 4,
    );
    y += 22;

    doc.setFont('times', 'bold');
    doc.setFontSize(24);
    doc.setTextColor(24, 24, 27);
    const titleLines = doc.splitTextToSize(session.examTitle, headerTextW);
    doc.text(titleLines, headerTextX, y + 2);
    y += Math.max(logoDataUrl ? 26 : 0, titleLines.length * 28 + 4);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(10);
    doc.setTextColor(82, 82, 91);
    doc.text(
      `Grading policy: ${session.strictness[0].toUpperCase() + session.strictness.slice(1)}  ·  ${session.rubric.questions.length} questions  ·  ${formatScore(stats.totalPossible)} total marks  ·  ${stats.studentCount} submissions`,
      margin,
      y + 10,
    );
    y += 28;

    doc.setDrawColor(207, 204, 195);
    doc.setLineWidth(1);
    doc.line(margin, y, pageWidth - margin, y);
    y += 22;

    // Class KPIs row
    const kpis = [
      { label: 'Class Average', value: `${formatScore(stats.averageScore)} / ${formatScore(stats.totalPossible)} (${formatPercent(stats.averagePct)})` },
      { label: 'Median Score', value: formatPercent(stats.medianPct) },
      { label: 'Highest Score', value: `${formatScore(stats.highestScore)} / ${formatScore(stats.totalPossible)} (${formatPercent(stats.highestPct)})` },
      { label: 'Pass Rate (>= 35%)', value: formatPercent(stats.passRatePct) },
    ];
    const colW = contentWidth / 4;
    kpis.forEach((kpi, idx) => {
      const x = margin + idx * colW;
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8.5);
      doc.setTextColor(113, 113, 122);
      doc.text(kpi.label, x, y);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(11.5);
      doc.setTextColor(24, 24, 27);
      doc.text(kpi.value, x, y + 16);
    });
    y += 40;

    // Leaderboard Table
    doc.setFont('times', 'bold');
    doc.setFontSize(14);
    doc.setTextColor(24, 24, 27);
    doc.text('01. Class Leaderboard', margin, y);
    y += 10;

    autoTable(doc, {
      startY: y,
      margin: { left: margin, right: margin },
      head: [['Rank', 'Student', 'Score', '%', 'Grade', 'Correct', 'Partial', 'Missed']],
      body: stats.ranked.map((entry) => {
        const gradeBand = getGradeFromPercentage(entry.report.percentage);
        return [
          entry.isTied ? `=${entry.rank}` : String(entry.rank),
          entry.report.studentName,
          `${formatScore(entry.report.totalAwarded)} / ${formatScore(entry.report.totalPossible)}`,
          formatPercent(entry.report.percentage),
          `Grade ${gradeBand.grade} (${gradeBand.division})`,
          String(entry.correctCount),
          String(entry.partialCount),
          String(entry.incorrectCount + entry.unansweredCount),
        ];
      }),
      styles: {
        font: 'helvetica',
        fontSize: 8.5,
        cellPadding: 5.5,
        textColor: [24, 24, 27],
        lineColor: [228, 226, 220],
        lineWidth: 0.5,
      },
      headStyles: {
        fillColor: [242, 241, 236],
        textColor: [24, 24, 27],
        fontStyle: 'bold',
      },
      columnStyles: {
        0: { halign: 'center', cellWidth: 36 },
        2: { halign: 'right' },
        3: { halign: 'right' },
        5: { halign: 'right' },
        6: { halign: 'right' },
        7: { halign: 'right' },
      },
    });

    y = (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? y + 100;
    y += 28;

    // Question Analysis Table
    y = ensureSpace(y, 120);
    doc.setFont('times', 'bold');
    doc.setFontSize(14);
    doc.setTextColor(24, 24, 27);
    doc.text('02. Question-by-Question Class Analysis', margin, y);
    y += 10;

    autoTable(doc, {
      startY: y,
      margin: { left: margin, right: margin },
      head: [['Question', 'Prompt Summary', 'Class Avg', 'Accuracy', 'Full Credit']],
      body: stats.questionMetrics.map((qm) => [
        qm.questionNumber,
        qm.prompt.length > 90 ? `${qm.prompt.slice(0, 90)}...` : qm.prompt,
        `${formatScore(qm.averageScore)} / ${formatScore(qm.maxMarks)}`,
        formatPercent(qm.averagePct),
        `${qm.fullCreditCount} / ${stats.studentCount}`,
      ]),
      styles: {
        font: 'helvetica',
        fontSize: 8.5,
        cellPadding: 6,
        textColor: [24, 24, 27],
        lineColor: [228, 226, 220],
        lineWidth: 0.5,
      },
      headStyles: {
        fillColor: [242, 241, 236],
        textColor: [24, 24, 27],
        fontStyle: 'bold',
      },
      columnStyles: {
        0: { cellWidth: 52, fontStyle: 'bold' },
        2: { halign: 'right', cellWidth: 66 },
        3: { halign: 'right', cellWidth: 58 },
        4: { halign: 'right', cellWidth: 62 },
      },
    });
  }

  const targetEntries = singleStudent
    ? stats.ranked.filter((e) => e.report.submissionId === singleStudent.submissionId)
    : stats.ranked;

  targetEntries.forEach((entry, idx) => {
    if (!singleStudent || idx > 0) {
      doc.addPage();
    }
    const r = entry.report;
    let sy = margin;

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.setTextColor(113, 113, 122);
    doc.text(
      `Student Evaluation  ·  Rank ${entry.isTied ? `=${entry.rank}` : entry.rank} of ${stats.studentCount}  ·  ${session.examTitle}`,
      margin,
      sy,
    );
    sy += 20;

    doc.setFont('times', 'bold');
    doc.setFontSize(22);
    doc.setTextColor(24, 24, 27);
    doc.text(r.studentName, margin, sy);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(16);
    doc.setTextColor(30, 58, 138);
    const studentGradeBand = getGradeFromPercentage(r.percentage);
    doc.text(
      `${formatScore(r.totalAwarded)} / ${formatScore(r.totalPossible)} (${formatPercent(r.percentage)})`,
      pageWidth - margin,
      sy - 6,
      { align: 'right' },
    );
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9.5);
    doc.setTextColor(82, 82, 91);
    doc.text(
      `Grade ${studentGradeBand.grade} — ${studentGradeBand.division}`,
      pageWidth - margin,
      sy + 8,
      { align: 'right' },
    );
    sy += 16;

    doc.setDrawColor(207, 204, 195);
    doc.setLineWidth(0.8);
    doc.line(margin, sy, pageWidth - margin, sy);
    sy += 16;

    if (r.summaryRemark) {
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(9.5);
      doc.setTextColor(39, 39, 42);
      const remarkLines = doc.splitTextToSize(r.summaryRemark, contentWidth);
      doc.text(remarkLines, margin, sy);
      sy += remarkLines.length * 13 + 10;
    }

    if (r.strengths.length > 0 || r.areasToImprove.length > 0) {
      const halfW = (contentWidth - 18) / 2;
      const startY = sy;

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8.5);
      doc.setTextColor(22, 101, 52);
      doc.text('Strengths', margin, startY);
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8.5);
      doc.setTextColor(39, 39, 42);
      let leftY = startY + 12;
      for (const s of r.strengths.slice(0, 4)) {
        const lines = doc.splitTextToSize(`• ${s}`, halfW);
        doc.text(lines, margin, leftY);
        leftY += lines.length * 11 + 2;
      }

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8.5);
      doc.setTextColor(153, 27, 27);
      doc.text('Areas to Improve', margin + halfW + 18, startY);
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8.5);
      doc.setTextColor(39, 39, 42);
      let rightY = startY + 12;
      for (const a of r.areasToImprove.slice(0, 4)) {
        const lines = doc.splitTextToSize(`• ${a}`, halfW);
        doc.text(lines, margin + halfW + 18, rightY);
        rightY += lines.length * 11 + 2;
      }

      sy = Math.max(leftY, rightY) + 12;
    }

    for (const q of r.questions) {
      const statusLabel =
        q.status === 'correct'
          ? 'Correct'
          : q.status === 'partial'
            ? 'Partial'
            : q.status === 'unanswered'
              ? 'Unanswered'
              : 'Needs Correction';

      const promptLines = doc.splitTextToSize(q.questionPrompt, contentWidth - 20);
      const ansLines = doc.splitTextToSize(q.studentAnswerTranscript || 'No response provided.', contentWidth - 20);
      const fbLines = doc.splitTextToSize(q.teacherFeedback, contentWidth - 20);
      const corrText = q.corrections.map((c) => `• ${c}`).join('\n');
      const corrLines = corrText ? doc.splitTextToSize(corrText, contentWidth - 20) : [];
      const modelLines = q.modelAnswer ? doc.splitTextToSize(q.modelAnswer, contentWidth - 20) : [];

      const estimatedHeight =
        34 +
        promptLines.length * 11 +
        18 +
        ansLines.length * 10.5 +
        18 +
        fbLines.length * 10.5 +
        (corrLines.length > 0 ? 18 + corrLines.length * 10.5 : 0) +
        (modelLines.length > 0 ? 18 + modelLines.length * 10.5 : 0) +
        16;

      sy = ensureSpace(sy, Math.min(estimatedHeight, 260));

      doc.setDrawColor(228, 226, 220);
      doc.setLineWidth(0.6);
      doc.line(margin, sy, pageWidth - margin, sy);
      sy += 14;

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(10);
      doc.setTextColor(24, 24, 27);
      doc.text(`${q.questionNumber}  ·  ${statusLabel}`, margin, sy);
      doc.setTextColor(
        q.status === 'correct' ? 22 : q.status === 'partial' ? 146 : 153,
        q.status === 'correct' ? 101 : q.status === 'partial' ? 64 : 27,
        q.status === 'correct' ? 52 : q.status === 'partial' ? 14 : 27,
      );
      doc.text(`${formatScore(q.awardedMarks)} / ${formatScore(q.maxMarks)}`, pageWidth - margin, sy, {
        align: 'right',
      });
      sy += 13;

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8.8);
      doc.setTextColor(82, 82, 91);
      doc.text(promptLines, margin, sy);
      sy += promptLines.length * 11 + 8;

      const writeBlock = (label: string, lines: string[], color: [number, number, number]) => {
        if (lines.length === 0) return;
        sy = ensureSpace(sy, 14 + lines.length * 10.5);
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(8);
        doc.setTextColor(color[0], color[1], color[2]);
        doc.text(label, margin + 8, sy);
        sy += 10;
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(8.5);
        doc.setTextColor(39, 39, 42);
        doc.text(lines, margin + 8, sy);
        sy += lines.length * 10.5 + 7;
      };

      writeBlock('Student Response', ansLines, [113, 113, 122]);
      writeBlock('Teacher Feedback', fbLines, [24, 24, 27]);
      if (corrLines.length > 0) writeBlock('Corrections', corrLines, [153, 27, 27]);
      if (modelLines.length > 0) writeBlock('Model Answer', modelLines, [30, 58, 138]);
      sy += 6;
    }
  });

  addFooterAllPages();

  const suffix = singleStudent ? `-${slugifyFilename(singleStudent.studentName)}` : '-report';
  doc.save(`${slugifyFilename(session.examTitle)}${suffix}.pdf`);
}
