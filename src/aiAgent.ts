/**
 * AI Agent for Feedback Analysis and Reporting
 * Provides conversational insights and automated reports
 */

import type { Feedback } from './db';
import { PMAnalytics } from './analytics';

export interface AIAgentResponse {
	response: string;
	insights: string[];
	recommendations: string[];
	metrics?: {
		keyMetric: string;
		value: number | string;
		trend?: 'up' | 'down' | 'stable';
	};
}

export interface DailyReport {
	date: string;
	summary: string;
	keyInsights: string[];
	topThemes: Array<{ theme: string; count: number; sentiment: string }>;
	urgentItems: Array<{ title: string; urgency: number; source: string }>;
	recommendations: string[];
	happinessIndex: number;
	csatScore: number;
}

export class FeedbackAIAgent {
	constructor(private openaiApiKey: string) {}

	async askQuestion(question: string, feedbacks: Feedback[], metrics: any): Promise<AIAgentResponse> {
		if (!this.openaiApiKey) {
			return this.fallbackResponse(question, feedbacks, metrics);
		}

		// Prepare context about the feedback
		const totalFeedback = feedbacks.length;
		const positiveCount = feedbacks.filter(f => f.sentiment_label === 'positive').length;
		const negativeCount = feedbacks.filter(f => f.sentiment_label === 'negative').length;
		const avgUrgency = feedbacks
			.filter(f => f.urgency_score)
			.reduce((sum, f) => sum + (f.urgency_score || 0), 0) / feedbacks.filter(f => f.urgency_score).length || 0;

		const topThemes = this.extractTopThemes(feedbacks);
		const sourceBreakdown = this.getSourceBreakdown(feedbacks);

		const context = `
Feedback Analysis Context:
- Total feedback: ${totalFeedback}
- Positive: ${positiveCount} (${Math.round((positiveCount / totalFeedback) * 100)}%)
- Negative: ${negativeCount} (${Math.round((negativeCount / totalFeedback) * 100)}%)
- Average urgency: ${avgUrgency.toFixed(1)}/5
- Top themes: ${topThemes.slice(0, 5).map(t => t.theme).join(', ')}
- Sources: ${Object.entries(sourceBreakdown).map(([s, c]) => `${s}: ${c}`).join(', ')}
- Happiness Index: ${metrics.happinessIndex || 'N/A'}
- CSAT Score: ${metrics.csatScore || 'N/A'}%

Recent feedback samples:
${feedbacks.slice(0, 5).map(f => `- [${f.source}] ${f.title || f.content.substring(0, 100)} (${f.sentiment_label}, urgency: ${f.urgency_score || 'N/A'})`).join('\n')}
`;

		try {
			const response = await fetch('https://api.openai.com/v1/chat/completions', {
				method: 'POST',
				headers: {
					'Content-Type': 'application/json',
					'Authorization': `Bearer ${this.openaiApiKey}`
				},
				body: JSON.stringify({
					model: 'gpt-4o-mini',
					messages: [
						{
							role: 'system',
							content: `You are an AI Product Manager assistant analyzing customer feedback. Provide concise, actionable insights. Always include:
1. A direct answer to the question
2. 2-3 key insights
3. 2-3 specific recommendations
4. One key metric if relevant

Format your response as JSON:
{
  "response": "direct answer to the question",
  "insights": ["insight 1", "insight 2", "insight 3"],
  "recommendations": ["recommendation 1", "recommendation 2"],
  "metrics": {
    "keyMetric": "metric name",
    "value": "metric value",
    "trend": "up|down|stable"
  }
}`
						},
						{
							role: 'user',
							content: `${context}\n\nQuestion: ${question}\n\nProvide your analysis as JSON.`
						}
					],
					max_tokens: 800,
					temperature: 0.7,
					response_format: { type: 'json_object' }
				})
			});

			if (!response.ok) {
				throw new Error(`OpenAI API error: ${response.status}`);
			}

			const data = await response.json();
			const content = data.choices?.[0]?.message?.content || '{}';
			const agentResponse = JSON.parse(content) as AIAgentResponse;

			return agentResponse;
		} catch (error) {
			console.error('AI Agent error:', error);
			return this.fallbackResponse(question, feedbacks, metrics);
		}
	}

	async generateDailyReport(feedbacks: Feedback[], metrics: any): Promise<DailyReport> {
		const today = new Date().toISOString().split('T')[0];
		const todayFeedback = feedbacks.filter(f => {
			const feedbackDate = new Date(f.created_at).toISOString().split('T')[0];
			return feedbackDate === today;
		});

		if (todayFeedback.length === 0) {
			return {
				date: today,
				summary: 'No feedback received today.',
				keyInsights: [],
				topThemes: [],
				urgentItems: [],
				recommendations: ['Continue monitoring feedback channels.'],
				happinessIndex: 50,
				csatScore: 0
			};
		}

		const topThemes = this.extractTopThemes(todayFeedback);
		const urgentItems = todayFeedback
			.filter(f => f.urgency_score && f.urgency_score >= 4)
			.sort((a, b) => (b.urgency_score || 0) - (a.urgency_score || 0))
			.slice(0, 5)
			.map(f => ({
				title: f.title || f.content.substring(0, 60) + '...',
				urgency: f.urgency_score || 0,
				source: f.source
			}));

		const happinessIndex = PMAnalytics.calculateHappinessIndex(todayFeedback);
		const csatScore = PMAnalytics.calculateCSAT(todayFeedback);

		// Generate AI summary
		let summary = '';
		let keyInsights: string[] = [];
		let recommendations: string[] = [];

		if (this.openaiApiKey) {
			try {
				const prompt = `Generate a daily feedback report summary for today (${today}).

Today's Feedback:
- Total: ${todayFeedback.length}
- Positive: ${todayFeedback.filter(f => f.sentiment_label === 'positive').length}
- Negative: ${todayFeedback.filter(f => f.sentiment_label === 'negative').length}
- Happiness Index: ${happinessIndex}
- CSAT: ${csatScore}%
- Top themes: ${topThemes.slice(0, 3).map(t => `${t.theme} (${t.count})`).join(', ')}
- Urgent items: ${urgentItems.length}

Provide a concise 2-3 sentence summary, 3 key insights, and 3 actionable recommendations. Format as JSON:
{
  "summary": "brief summary",
  "insights": ["insight 1", "insight 2", "insight 3"],
  "recommendations": ["rec 1", "rec 2", "rec 3"]
}`;

				const response = await fetch('https://api.openai.com/v1/chat/completions', {
					method: 'POST',
					headers: {
						'Content-Type': 'application/json',
						'Authorization': `Bearer ${this.openaiApiKey}`
					},
					body: JSON.stringify({
						model: 'gpt-4o-mini',
						messages: [
							{
								role: 'system',
								content: 'You are a Product Manager assistant. Provide concise, actionable daily reports.'
							},
							{
								role: 'user',
								content: prompt
							}
						],
						max_tokens: 600,
						temperature: 0.7,
						response_format: { type: 'json_object' }
					})
				});

				if (response.ok) {
					const data = await response.json();
					const content = data.choices?.[0]?.message?.content || '{}';
					const report = JSON.parse(content);
					summary = report.summary || '';
					keyInsights = report.insights || [];
					recommendations = report.recommendations || [];
				}
			} catch (error) {
				console.error('Daily report generation error:', error);
			}
		}

		// Fallback if AI fails
		if (!summary) {
			summary = `Received ${todayFeedback.length} feedback entries today. ${todayFeedback.filter(f => f.sentiment_label === 'positive').length} positive, ${todayFeedback.filter(f => f.sentiment_label === 'negative').length} negative.`;
			keyInsights = [
				`Happiness Index: ${happinessIndex}/100`,
				`Top theme: ${topThemes[0]?.theme || 'N/A'} with ${topThemes[0]?.count || 0} mentions`,
				`${urgentItems.length} urgent items require attention`
			];
			recommendations = [
				'Review urgent feedback items',
				'Monitor theme trends',
				'Follow up on negative feedback'
			];
		}

		return {
			date: today,
			summary,
			keyInsights,
			topThemes: topThemes.slice(0, 5).map(t => ({
				theme: t.theme,
				count: t.count,
				sentiment: this.getThemeSentiment(todayFeedback, t.theme)
			})),
			urgentItems,
			recommendations,
			happinessIndex,
			csatScore
		};
	}

	async generateWeeklyReport(feedbacks: Feedback[], metrics: any): Promise<DailyReport> {
		const weekAgo = Date.now() - (7 * 24 * 60 * 60 * 1000);
		const weekFeedback = feedbacks.filter(f => f.created_at >= weekAgo);

		return await this.generateReportForPeriod(weekFeedback, metrics, 'week');
	}

	private async generateReportForPeriod(
		feedbacks: Feedback[],
		metrics: any,
		period: 'day' | 'week' | 'month'
	): Promise<DailyReport> {
		const periodName = period === 'day' ? 'today' : period === 'week' ? 'this week' : 'this month';
		const date = new Date().toISOString().split('T')[0];

		const topThemes = this.extractTopThemes(feedbacks);
		const urgentItems = feedbacks
			.filter(f => f.urgency_score && f.urgency_score >= 4)
			.sort((a, b) => (b.urgency_score || 0) - (a.urgency_score || 0))
			.slice(0, 10)
			.map(f => ({
				title: f.title || f.content.substring(0, 60) + '...',
				urgency: f.urgency_score || 0,
				source: f.source
			}));

		const happinessIndex = PMAnalytics.calculateHappinessIndex(feedbacks);
		const csatScore = PMAnalytics.calculateCSAT(feedbacks);

		let summary = '';
		let keyInsights: string[] = [];
		let recommendations: string[] = [];

		if (this.openaiApiKey && feedbacks.length > 0) {
			try {
				const prompt = `Generate a ${period} feedback report summary for ${periodName}.

${period === 'week' ? 'Week' : period === 'month' ? 'Month' : 'Day'}'s Feedback:
- Total: ${feedbacks.length}
- Positive: ${feedbacks.filter(f => f.sentiment_label === 'positive').length}
- Negative: ${feedbacks.filter(f => f.sentiment_label === 'negative').length}
- Happiness Index: ${happinessIndex}
- CSAT: ${csatScore}%
- Top themes: ${topThemes.slice(0, 5).map(t => `${t.theme} (${t.count})`).join(', ')}
- Urgent items: ${urgentItems.length}

Provide a comprehensive summary, 4-5 key insights, and 4-5 actionable recommendations. Format as JSON:
{
  "summary": "comprehensive summary",
  "insights": ["insight 1", "insight 2", "insight 3", "insight 4"],
  "recommendations": ["rec 1", "rec 2", "rec 3", "rec 4"]
}`;

				const response = await fetch('https://api.openai.com/v1/chat/completions', {
					method: 'POST',
					headers: {
						'Content-Type': 'application/json',
						'Authorization': `Bearer ${this.openaiApiKey}`
					},
					body: JSON.stringify({
						model: 'gpt-4o-mini',
						messages: [
							{
								role: 'system',
								content: 'You are a Product Manager assistant. Provide comprehensive, actionable reports.'
							},
							{
								role: 'user',
								content: prompt
							}
						],
						max_tokens: 800,
						temperature: 0.7,
						response_format: { type: 'json_object' }
					})
				});

				if (response.ok) {
					const data = await response.json();
					const content = data.choices?.[0]?.message?.content || '{}';
					const report = JSON.parse(content);
					summary = report.summary || '';
					keyInsights = report.insights || [];
					recommendations = report.recommendations || [];
				}
			} catch (error) {
				console.error('Report generation error:', error);
			}
		}

		if (!summary && feedbacks.length > 0) {
			summary = `Received ${feedbacks.length} feedback entries ${periodName}.`;
			keyInsights = [
				`Happiness Index: ${happinessIndex}/100`,
				`CSAT Score: ${csatScore}%`,
				`Top theme: ${topThemes[0]?.theme || 'N/A'}`,
				`${urgentItems.length} urgent items`
			];
			recommendations = [
				'Review urgent feedback',
				'Address top themes',
				'Follow up on negative feedback',
				'Celebrate positive feedback'
			];
		}

		return {
			date,
			summary: summary || `No feedback ${periodName}.`,
			keyInsights,
			topThemes: topThemes.slice(0, 5).map(t => ({
				theme: t.theme,
				count: t.count,
				sentiment: this.getThemeSentiment(feedbacks, t.theme)
			})),
			urgentItems,
			recommendations,
			happinessIndex,
			csatScore
		};
	}

	formatForSlack(report: DailyReport): string {
		return `📊 *Daily Feedback Report - ${report.date}*

*Summary:*
${report.summary}

*Key Insights:*
${report.keyInsights.map(i => `• ${i}`).join('\n')}

*Top Themes:*
${report.topThemes.map(t => `• ${t.theme}: ${t.count} mentions (${t.sentiment})`).join('\n')}

*Urgent Items (${report.urgentItems.length}):*
${report.urgentItems.slice(0, 3).map(item => `• [${item.source}] ${item.title} (Urgency: ${item.urgency}/5)`).join('\n')}

*Metrics:*
• Happiness Index: ${report.happinessIndex}/100
• CSAT Score: ${report.csatScore}%

*Recommendations:*
${report.recommendations.map(r => `• ${r}`).join('\n')}`;
	}

	formatForDiscord(report: DailyReport): string {
		return `📊 **Daily Feedback Report - ${report.date}**

**Summary:**
${report.summary}

**Key Insights:**
${report.keyInsights.map(i => `• ${i}`).join('\n')}

**Top Themes:**
${report.topThemes.map(t => `• ${t.theme}: ${t.count} mentions (${t.sentiment})`).join('\n')}

**Urgent Items (${report.urgentItems.length}):**
${report.urgentItems.slice(0, 3).map(item => `• [${item.source}] ${item.title} (Urgency: ${item.urgency}/5)`).join('\n')}

**Metrics:**
• Happiness Index: ${report.happinessIndex}/100
• CSAT Score: ${report.csatScore}%

**Recommendations:**
${report.recommendations.map(r => `• ${r}`).join('\n')}`;
	}

	private extractTopThemes(feedbacks: Feedback[]): Array<{ theme: string; count: number }> {
		const themeCounts: Record<string, number> = {};

		for (const feedback of feedbacks) {
			if (feedback.themes) {
				const themes = Array.isArray(feedback.themes) ? feedback.themes : JSON.parse(feedback.themes as any);
				for (const theme of themes) {
					themeCounts[theme] = (themeCounts[theme] || 0) + 1;
				}
			}
		}

		return Object.entries(themeCounts)
			.map(([theme, count]) => ({ theme, count }))
			.sort((a, b) => b.count - a.count);
	}

	private getSourceBreakdown(feedbacks: Feedback[]): Record<string, number> {
		const breakdown: Record<string, number> = {};
		for (const feedback of feedbacks) {
			breakdown[feedback.source] = (breakdown[feedback.source] || 0) + 1;
		}
		return breakdown;
	}

	private getThemeSentiment(feedbacks: Feedback[], theme: string): string {
		const themeFeedback = feedbacks.filter(f => {
			if (!f.themes) return false;
			const themes = Array.isArray(f.themes) ? f.themes : JSON.parse(f.themes as any);
			return themes.includes(theme);
		});

		const positive = themeFeedback.filter(f => f.sentiment_label === 'positive').length;
		const negative = themeFeedback.filter(f => f.sentiment_label === 'negative').length;
		const total = themeFeedback.length;

		if (total === 0) return 'neutral';
		if (positive > negative * 1.5) return 'positive';
		if (negative > positive * 1.5) return 'negative';
		return 'mixed';
	}

	private fallbackResponse(question: string, feedbacks: Feedback[], metrics: any): AIAgentResponse {
		const total = feedbacks.length;
		const positive = feedbacks.filter(f => f.sentiment_label === 'positive').length;
		const negative = feedbacks.filter(f => f.sentiment_label === 'negative').length;

		return {
			response: `Based on ${total} feedback entries: ${positive} positive, ${negative} negative. Happiness Index: ${metrics.happinessIndex || 'N/A'}.`,
			insights: [
				`Total feedback: ${total}`,
				`Sentiment breakdown: ${positive} positive, ${negative} negative`,
				`Happiness Index: ${metrics.happinessIndex || 'N/A'}`
			],
			recommendations: [
				'Review negative feedback for improvement opportunities',
				'Celebrate positive feedback themes',
				'Monitor trends over time'
			],
			metrics: {
				keyMetric: 'Happiness Index',
				value: metrics.happinessIndex || 50,
				trend: 'stable'
			}
		};
	}
}

