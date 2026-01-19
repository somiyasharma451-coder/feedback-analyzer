/**
 * Email Report Generator
 * Creates beautiful Cloudflare-branded email reports
 */

import type { Feedback } from './db';
import { PMAnalytics } from './analytics';

export interface EmailReport {
	to: string;
	subject: string;
	html: string;
	text: string;
	replyTo?: string;
}

export class EmailReportGenerator {
	static generateEmailReport(
		feedbacks: Feedback[],
		metrics: any,
		toEmail: string
	): EmailReport {
		const today = new Date().toLocaleDateString('en-US', { 
			weekday: 'long', 
			year: 'numeric', 
			month: 'long', 
			day: 'numeric' 
		});

		// Get today's feedback
		const todayStart = new Date();
		todayStart.setHours(0, 0, 0, 0);
		const todayEnd = new Date();
		todayEnd.setHours(23, 59, 59, 999);
		
		const todayFeedback = feedbacks.filter(f => {
			const feedbackDate = new Date(f.created_at);
			return feedbackDate >= todayStart && feedbackDate <= todayEnd;
		});

		// Get urgent issues (urgency >= 4)
		const urgentIssues = feedbacks
			.filter(f => f.urgency_score && f.urgency_score >= 4)
			.sort((a, b) => (b.urgency_score || 0) - (a.urgency_score || 0))
			.slice(0, 10);

		// Calculate today's metrics
		const todayMetrics = PMAnalytics.calculateAllMetrics(todayFeedback, 1);
		const allTimeMetrics = metrics;

		const html = this.generateHTMLTemplate(
			today,
			todayFeedback.length,
			todayMetrics,
			allTimeMetrics,
			urgentIssues
		);

		const text = this.generateTextTemplate(
			today,
			todayFeedback.length,
			todayMetrics,
			allTimeMetrics,
			urgentIssues
		);

		return {
			to: toEmail,
			subject: `📊 Daily Feedback Report - ${today}`,
			html,
			text,
			replyTo: 'somiyasharma451@gmail.com' // Reply-to address
		};
	}

	private static generateHTMLTemplate(
		date: string,
		todayCount: number,
		todayMetrics: any,
		allTimeMetrics: any,
		urgentIssues: Feedback[]
	): string {
		return `
<!DOCTYPE html>
<html>
<head>
	<meta charset="UTF-8">
	<meta name="viewport" content="width=device-width, initial-scale=1.0">
	<title>Daily Feedback Report</title>
</head>
<body style="margin: 0; padding: 0; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif; background-color: #f5f5f5;">
	<table width="100%" cellpadding="0" cellspacing="0" style="background-color: #f5f5f5; padding: 40px 20px;">
		<tr>
			<td align="center">
				<table width="600" cellpadding="0" cellspacing="0" style="background-color: #ffffff; border-radius: 12px; overflow: hidden; box-shadow: 0 4px 6px rgba(0, 0, 0, 0.1);">
					<!-- Header -->
					<tr>
						<td style="background: linear-gradient(135deg, #F38020 0%, #FF9500 100%); padding: 40px 30px; text-align: center;">
							<h1 style="margin: 0; color: #ffffff; font-size: 28px; font-weight: 700;">📊 Daily Feedback Report</h1>
							<p style="margin: 10px 0 0 0; color: rgba(255, 255, 255, 0.9); font-size: 16px;">${date}</p>
						</td>
					</tr>

					<!-- Metrics Section -->
					<tr>
						<td style="padding: 30px;">
							<h2 style="margin: 0 0 20px 0; color: #0A0E27; font-size: 20px; font-weight: 600;">Today's Overview</h2>
							<table width="100%" cellpadding="0" cellspacing="0">
								<tr>
									<td width="50%" style="padding: 15px; background-color: #f8f9fa; border-radius: 8px; text-align: center; margin-right: 10px;">
										<div style="font-size: 32px; font-weight: 700; color: #F38020; margin-bottom: 5px;">${todayCount}</div>
										<div style="font-size: 12px; color: #6c757d; text-transform: uppercase; letter-spacing: 0.5px;">New Feedback</div>
									</td>
									<td width="50%" style="padding: 15px; background-color: #f8f9fa; border-radius: 8px; text-align: center; margin-left: 10px;">
										<div style="font-size: 32px; font-weight: 700; color: #F38020; margin-bottom: 5px;">${todayMetrics.happinessIndex || 50}</div>
										<div style="font-size: 12px; color: #6c757d; text-transform: uppercase; letter-spacing: 0.5px;">Happiness Index</div>
									</td>
								</tr>
							</table>
						</td>
					</tr>

					<!-- Key Metrics -->
					<tr>
						<td style="padding: 0 30px 30px 30px;">
							<table width="100%" cellpadding="0" cellspacing="0" style="background-color: #0A0E27; border-radius: 8px; padding: 20px;">
								<tr>
									<td width="33%" style="text-align: center; padding: 10px;">
										<div style="font-size: 24px; font-weight: 700; color: #10B981; margin-bottom: 5px;">${todayMetrics.csatScore || 0}%</div>
										<div style="font-size: 11px; color: #9AA0A6; text-transform: uppercase;">CSAT Score</div>
									</td>
									<td width="33%" style="text-align: center; padding: 10px; border-left: 1px solid #2D3748; border-right: 1px solid #2D3748;">
										<div style="font-size: 24px; font-weight: 700; color: #3B82F6; margin-bottom: 5px;">${todayMetrics.npsScore || 0}</div>
										<div style="font-size: 11px; color: #9AA0A6; text-transform: uppercase;">NPS Score</div>
									</td>
									<td width="33%" style="text-align: center; padding: 10px;">
										<div style="font-size: 24px; font-weight: 700; color: #F59E0B; margin-bottom: 5px;">${todayMetrics.velocity?.daily || 0}</div>
										<div style="font-size: 11px; color: #9AA0A6; text-transform: uppercase;">Daily Velocity</div>
									</td>
								</tr>
							</table>
						</td>
					</tr>

					<!-- Urgent Issues -->
					<tr>
						<td style="padding: 0 30px 30px 30px;">
							<h2 style="margin: 0 0 20px 0; color: #0A0E27; font-size: 20px; font-weight: 600;">🚨 Top Urgent Issues (Require Immediate Attention)</h2>
							${urgentIssues.length > 0 ? urgentIssues.map((issue, index) => `
								<div style="background-color: #fff5f5; border-left: 4px solid #EF4444; padding: 15px; margin-bottom: 15px; border-radius: 6px;">
									<div style="display: flex; justify-content: space-between; align-items: start; margin-bottom: 8px;">
										<div style="font-weight: 600; color: #0A0E27; font-size: 16px;">#${index + 1}. ${this.escapeHtml(issue.title || issue.content.substring(0, 60) + '...')}</div>
										<div style="background-color: #EF4444; color: white; padding: 4px 12px; border-radius: 12px; font-size: 11px; font-weight: 600;">Urgency: ${issue.urgency_score}/5</div>
									</div>
									<div style="color: #6c757d; font-size: 14px; margin-bottom: 8px;">
										${this.escapeHtml(issue.content.length > 200 ? issue.content.substring(0, 200) + '...' : issue.content)}
									</div>
									<div style="display: flex; gap: 15px; font-size: 12px; color: #6c757d;">
										<span> source: ${issue.source}</span>
										${issue.sentiment_label ? `<span>💭 ${issue.sentiment_label}</span>` : ''}
										${issue.themes && Array.isArray(issue.themes) && issue.themes.length > 0 ? `<span>🏷️ ${issue.themes[0]}</span>` : ''}
									</div>
									${issue.summary ? `
										<div style="margin-top: 10px; padding: 10px; background-color: white; border-radius: 4px; font-size: 13px; color: #495057;">
											<strong>AI Summary:</strong> ${this.escapeHtml(issue.summary)}
										</div>
									` : ''}
								</div>
							`).join('') : `
								<div style="background-color: #f8f9fa; padding: 20px; text-align: center; border-radius: 6px; color: #6c757d;">
									✅ No urgent issues today! Great job!
								</div>
							`}
						</td>
					</tr>

					<!-- Top Themes -->
					<tr>
						<td style="padding: 0 30px 30px 30px;">
							<h2 style="margin: 0 0 20px 0; color: #0A0E27; font-size: 20px; font-weight: 600;">📈 Top Themes Today</h2>
							${todayMetrics.topThemes && todayMetrics.topThemes.length > 0 ? `
								<table width="100%" cellpadding="0" cellspacing="0">
									${todayMetrics.topThemes.slice(0, 5).map((theme: any, index: number) => `
										<tr>
											<td style="padding: 12px; background-color: ${index % 2 === 0 ? '#f8f9fa' : '#ffffff'}; border-radius: 6px; margin-bottom: 8px;">
												<div style="display: flex; justify-content: space-between; align-items: center;">
													<span style="font-weight: 600; color: #0A0E27; text-transform: capitalize;">${this.escapeHtml(theme.theme)}</span>
													<span style="background-color: #F38020; color: white; padding: 4px 12px; border-radius: 12px; font-size: 12px; font-weight: 600;">${theme.count} mentions</span>
												</div>
											</td>
										</tr>
									`).join('')}
								</table>
							` : '<p style="color: #6c757d;">No theme data available for today.</p>'}
						</td>
					</tr>

					<!-- Action Items -->
					<tr>
						<td style="padding: 0 30px 30px 30px;">
							<h2 style="margin: 0 0 20px 0; color: #0A0E27; font-size: 20px; font-weight: 600;">✅ Recommended Actions</h2>
							${todayMetrics.actionItems && todayMetrics.actionItems.length > 0 ? `
								<table width="100%" cellpadding="0" cellspacing="0">
									${todayMetrics.actionItems.slice(0, 5).map((item: any) => `
										<tr>
											<td style="padding: 15px; background-color: #fff9e6; border-left: 4px solid #F59E0B; border-radius: 6px; margin-bottom: 10px;">
												<div style="display: flex; justify-content: space-between; align-items: start; margin-bottom: 5px;">
													<span style="font-weight: 600; color: #0A0E27; text-transform: capitalize;">${this.escapeHtml(item.theme)}</span>
													<span style="background-color: ${item.priority === 'high' ? '#EF4444' : item.priority === 'medium' ? '#F59E0B' : '#6c757d'}; color: white; padding: 4px 10px; border-radius: 12px; font-size: 10px; font-weight: 600; text-transform: uppercase;">${item.priority}</span>
												</div>
												<div style="color: #495057; font-size: 14px; margin-top: 5px;">${this.escapeHtml(item.recommendation)}</div>
											</td>
										</tr>
									`).join('')}
								</table>
							` : '<p style="color: #6c757d;">No specific action items for today.</p>'}
						</td>
					</tr>

					<!-- Footer -->
					<tr>
						<td style="background-color: #0A0E27; padding: 30px; text-align: center;">
							<p style="margin: 0; color: #9AA0A6; font-size: 14px;">Generated by Feedback Analyzer</p>
							<p style="margin: 10px 0 0 0; color: #9AA0A6; font-size: 12px;">Powered by Cloudflare Workers</p>
							<div style="margin-top: 20px;">
								<a href="https://feedback-analyzer.somiyasharma451.workers.dev" style="display: inline-block; background-color: #F38020; color: white; padding: 12px 24px; text-decoration: none; border-radius: 6px; font-weight: 600;">View Full Dashboard</a>
							</div>
						</td>
					</tr>
				</table>
			</td>
		</tr>
	</table>
</body>
</html>
		`.trim();
	}

	private static generateTextTemplate(
		date: string,
		todayCount: number,
		todayMetrics: any,
		allTimeMetrics: any,
		urgentIssues: Feedback[]
	): string {
		return `
Daily Feedback Report - ${date}

TODAY'S OVERVIEW
================
New Feedback: ${todayCount}
Happiness Index: ${todayMetrics.happinessIndex || 50}/100
CSAT Score: ${todayMetrics.csatScore || 0}%
NPS Score: ${todayMetrics.npsScore || 0}
Daily Velocity: ${todayMetrics.velocity?.daily || 0}

TOP URGENT ISSUES
=================
${urgentIssues.length > 0 ? urgentIssues.map((issue, index) => `
${index + 1}. ${issue.title || issue.content.substring(0, 60)}
   Urgency: ${issue.urgency_score}/5
   Source: ${issue.source}
   ${issue.summary ? `Summary: ${issue.summary}` : ''}
`).join('\n') : 'No urgent issues today!'}

TOP THEMES
==========
${todayMetrics.topThemes && todayMetrics.topThemes.length > 0 ? todayMetrics.topThemes.slice(0, 5).map((t: any) => `- ${t.theme}: ${t.count} mentions`).join('\n') : 'No themes available'}

RECOMMENDED ACTIONS
===================
${todayMetrics.actionItems && todayMetrics.actionItems.length > 0 ? todayMetrics.actionItems.slice(0, 5).map((item: any) => `- [${item.priority.toUpperCase()}] ${item.theme}: ${item.recommendation}`).join('\n') : 'No specific actions'}

View full dashboard: https://feedback-analyzer.somiyasharma451.workers.dev
		`.trim();
	}

	private static escapeHtml(text: string): string {
		if (!text) return '';
		return text
			.replace(/&/g, '&amp;')
			.replace(/</g, '&lt;')
			.replace(/>/g, '&gt;')
			.replace(/"/g, '&quot;')
			.replace(/'/g, '&#039;');
	}
}

