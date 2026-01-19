/**
 * Advanced Product Manager Analytics
 */

import type { Feedback } from './db';

export interface PMMetrics {
	happinessIndex: number; // 0-100 scale
	csatScore: number; // Customer Satisfaction Score
	npsScore: number; // Net Promoter Score (estimated)
	retentionCohorts: Array<{
		period: string; // e.g., "Week 1", "Week 2"
		newFeedback: number;
		repeatFeedback: number;
		retentionRate: number;
	}>;
	trends: {
		sentiment: Array<{ date: string; positive: number; neutral: number; negative: number }>;
		volume: Array<{ date: string; count: number }>;
		themes: Array<{ theme: string; trend: 'up' | 'down' | 'stable'; change: number }>;
	};
	priorityMatrix: Array<{
		id: string;
		title: string;
		urgency: number;
		value: number;
		sentiment: string;
		theme: string;
	}>;
	velocity: {
		daily: number;
		weekly: number;
		monthly: number;
		trend: 'increasing' | 'decreasing' | 'stable';
	};
	sourcePerformance: Array<{
		source: string;
		volume: number;
		sentiment: number;
		avgUrgency: number;
		happinessScore: number;
	}>;
	actionItems: Array<{
		priority: 'high' | 'medium' | 'low';
		theme: string;
		count: number;
		avgUrgency: number;
		recommendation: string;
	}>;
}

export class PMAnalytics {
	static calculateHappinessIndex(feedbacks: Feedback[]): number {
		if (feedbacks.length === 0) return 50;

		let totalScore = 0;
		let count = 0;

		for (const feedback of feedbacks) {
			// Convert sentiment score (-1 to 1) to 0-100 scale
			if (feedback.sentiment_score !== undefined) {
				const normalized = ((feedback.sentiment_score + 1) / 2) * 100;
				totalScore += normalized;
				count++;
			}
		}

		return count > 0 ? Math.round(totalScore / count) : 50;
	}

	static calculateCSAT(feedbacks: Feedback[]): number {
		if (feedbacks.length === 0) return 0;

		const positive = feedbacks.filter(f => f.sentiment_label === 'positive').length;
		return Math.round((positive / feedbacks.length) * 100);
	}

	static calculateNPS(feedbacks: Feedback[]): number {
		if (feedbacks.length === 0) return 0;

		const promoters = feedbacks.filter(f => 
			f.sentiment_label === 'positive' && (f.sentiment_score || 0) > 0.5
		).length;
		
		const detractors = feedbacks.filter(f => 
			f.sentiment_label === 'negative' && (f.sentiment_score || 0) < -0.3
		).length;

		const total = feedbacks.length;
		return Math.round(((promoters - detractors) / total) * 100);
	}

	static calculateRetentionCohorts(feedbacks: Feedback[]): Array<{
		period: string;
		newFeedback: number;
		repeatFeedback: number;
		retentionRate: number;
	}> {
		// Group by week
		const weeklyGroups: Record<string, Feedback[]> = {};
		const authors: Record<string, string[]> = {}; // author -> list of weeks they provided feedback

		for (const feedback of feedbacks) {
			if (!feedback.author) continue;

			const date = new Date(feedback.created_at);
			const weekStart = new Date(date);
			weekStart.setDate(date.getDate() - date.getDay()); // Start of week (Sunday)
			const weekKey = weekStart.toISOString().split('T')[0];

			if (!weeklyGroups[weekKey]) {
				weeklyGroups[weekKey] = [];
			}
			weeklyGroups[weekKey].push(feedback);

			if (!authors[feedback.author]) {
				authors[feedback.author] = [];
			}
			if (!authors[feedback.author].includes(weekKey)) {
				authors[feedback.author].push(weekKey);
			}
		}

		const weeks = Object.keys(weeklyGroups).sort();
		const cohorts: Array<{
			period: string;
			newFeedback: number;
			repeatFeedback: number;
			retentionRate: number;
		}> = [];

		for (let i = 0; i < weeks.length; i++) {
			const week = weeks[i];
			const weekFeedback = weeklyGroups[week];
			let newFeedback = 0;
			let repeatFeedback = 0;

			for (const feedback of weekFeedback) {
				if (!feedback.author) continue;
				const authorWeeks = authors[feedback.author] || [];
				const weekIndex = authorWeeks.indexOf(week);
				if (weekIndex === 0) {
					newFeedback++;
				} else {
					repeatFeedback++;
				}
			}

			const total = newFeedback + repeatFeedback;
			const retentionRate = total > 0 ? Math.round((repeatFeedback / total) * 100) : 0;

			cohorts.push({
				period: `Week ${i + 1} (${new Date(week).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })})`,
				newFeedback,
				repeatFeedback,
				retentionRate
			});
		}

		return cohorts;
	}

	static calculateTrends(feedbacks: Feedback[], days: number = 30): {
		sentiment: Array<{ date: string; positive: number; neutral: number; negative: number }>;
		volume: Array<{ date: string; count: number }>;
		themes: Array<{ theme: string; trend: 'up' | 'down' | 'stable'; change: number }>;
	} {
		// Group by day
		const dailyGroups: Record<string, Feedback[]> = {};
		const themeHistory: Record<string, number[]> = {};

		for (const feedback of feedbacks) {
			const date = new Date(feedback.created_at);
			const dateKey = date.toISOString().split('T')[0];

			if (!dailyGroups[dateKey]) {
				dailyGroups[dateKey] = [];
			}
			dailyGroups[dateKey].push(feedback);

			// Track themes over time
			if (feedback.themes) {
				const themes = Array.isArray(feedback.themes) ? feedback.themes : JSON.parse(feedback.themes as any);
				for (const theme of themes) {
					if (!themeHistory[theme]) {
						themeHistory[theme] = [];
					}
					themeHistory[theme].push(feedback.created_at);
				}
			}
		}

		const dates = Object.keys(dailyGroups).sort();
		const sentimentTrend = dates.map(date => {
			const dayFeedback = dailyGroups[date];
			return {
				date,
				positive: dayFeedback.filter(f => f.sentiment_label === 'positive').length,
				neutral: dayFeedback.filter(f => f.sentiment_label === 'neutral').length,
				negative: dayFeedback.filter(f => f.sentiment_label === 'negative').length
			};
		});

		const volumeTrend = dates.map(date => ({
			date,
			count: dailyGroups[date].length
		}));

		// Calculate theme trends (comparing first half vs second half)
		const themeTrends: Array<{ theme: string; trend: 'up' | 'down' | 'stable'; change: number }> = [];
		const midpoint = Math.floor(feedbacks.length / 2);
		const firstHalf = feedbacks.slice(0, midpoint);
		const secondHalf = feedbacks.slice(midpoint);

		const themeCountsFirst: Record<string, number> = {};
		const themeCountsSecond: Record<string, number> = {};

		for (const feedback of firstHalf) {
			if (feedback.themes) {
				const themes = Array.isArray(feedback.themes) ? feedback.themes : JSON.parse(feedback.themes as any);
				for (const theme of themes) {
					themeCountsFirst[theme] = (themeCountsFirst[theme] || 0) + 1;
				}
			}
		}

		for (const feedback of secondHalf) {
			if (feedback.themes) {
				const themes = Array.isArray(feedback.themes) ? feedback.themes : JSON.parse(feedback.themes as any);
				for (const theme of themes) {
					themeCountsSecond[theme] = (themeCountsSecond[theme] || 0) + 1;
				}
			}
		}

		const allThemes = new Set([...Object.keys(themeCountsFirst), ...Object.keys(themeCountsSecond)]);
		for (const theme of allThemes) {
			const first = themeCountsFirst[theme] || 0;
			const second = themeCountsSecond[theme] || 0;
			const change = second - first;
			const percentChange = first > 0 ? Math.round((change / first) * 100) : (second > 0 ? 100 : 0);

			let trend: 'up' | 'down' | 'stable' = 'stable';
			if (percentChange > 10) trend = 'up';
			else if (percentChange < -10) trend = 'down';

			themeTrends.push({ theme, trend, change: percentChange });
		}

		return {
			sentiment: sentimentTrend,
			volume: volumeTrend,
			themes: themeTrends.sort((a, b) => Math.abs(b.change) - Math.abs(a.change)).slice(0, 10)
		};
	}

	static calculatePriorityMatrix(feedbacks: Feedback[]): Array<{
		id: string;
		title: string;
		urgency: number;
		value: number;
		sentiment: string;
		theme: string;
	}> {
		return feedbacks
			.filter(f => f.urgency_score && f.value_score)
			.map(f => ({
				id: f.id,
				title: f.title || f.content.substring(0, 50) + '...',
				urgency: f.urgency_score || 3,
				value: f.value_score || 3,
				sentiment: f.sentiment_label || 'neutral',
				theme: Array.isArray(f.themes) && f.themes.length > 0 ? f.themes[0] : 'general'
			}))
			.sort((a, b) => {
				// Sort by priority: high urgency + high value first
				const priorityA = a.urgency * a.value;
				const priorityB = b.urgency * b.value;
				return priorityB - priorityA;
			})
			.slice(0, 20);
	}

	static calculateVelocity(feedbacks: Feedback[]): {
		daily: number;
		weekly: number;
		monthly: number;
		trend: 'increasing' | 'decreasing' | 'stable';
	} {
		if (feedbacks.length === 0) {
			return { daily: 0, weekly: 0, monthly: 0, trend: 'stable' };
		}

		const now = Date.now();
		const oneDayAgo = now - (24 * 60 * 60 * 1000);
		const oneWeekAgo = now - (7 * 24 * 60 * 60 * 1000);
		const oneMonthAgo = now - (30 * 24 * 60 * 60 * 1000);

		const daily = feedbacks.filter(f => f.created_at >= oneDayAgo).length;
		const weekly = feedbacks.filter(f => f.created_at >= oneWeekAgo).length;
		const monthly = feedbacks.filter(f => f.created_at >= oneMonthAgo).length;

		// Calculate trend (compare last week vs week before)
		const twoWeeksAgo = now - (14 * 24 * 60 * 60 * 1000);
		const lastWeek = feedbacks.filter(f => f.created_at >= oneWeekAgo && f.created_at < twoWeeksAgo).length;
		const thisWeek = feedbacks.filter(f => f.created_at >= oneWeekAgo).length;

		let trend: 'increasing' | 'decreasing' | 'stable' = 'stable';
		if (thisWeek > lastWeek * 1.1) trend = 'increasing';
		else if (thisWeek < lastWeek * 0.9) trend = 'decreasing';

		return { daily, weekly, monthly, trend };
	}

	static calculateSourcePerformance(feedbacks: Feedback[]): Array<{
		source: string;
		volume: number;
		sentiment: number;
		avgUrgency: number;
		happinessScore: number;
	}> {
		const sourceGroups: Record<string, Feedback[]> = {};

		for (const feedback of feedbacks) {
			if (!sourceGroups[feedback.source]) {
				sourceGroups[feedback.source] = [];
			}
			sourceGroups[feedback.source].push(feedback);
		}

		return Object.entries(sourceGroups).map(([source, sourceFeedback]) => {
			const sentimentScores = sourceFeedback
				.filter(f => f.sentiment_score !== undefined)
				.map(f => f.sentiment_score!);
			const avgSentiment = sentimentScores.length > 0
				? sentimentScores.reduce((a, b) => a + b, 0) / sentimentScores.length
				: 0;

			const urgencyScores = sourceFeedback
				.filter(f => f.urgency_score !== undefined)
				.map(f => f.urgency_score!);
			const avgUrgency = urgencyScores.length > 0
				? urgencyScores.reduce((a, b) => a + b, 0) / urgencyScores.length
				: 0;

			const happinessScore = PMAnalytics.calculateHappinessIndex(sourceFeedback);

			return {
				source,
				volume: sourceFeedback.length,
				sentiment: Math.round(avgSentiment * 100) / 100,
				avgUrgency: Math.round(avgUrgency * 100) / 100,
				happinessScore
			};
		}).sort((a, b) => b.volume - a.volume);
	}

	static generateActionItems(feedbacks: Feedback[]): Array<{
		priority: 'high' | 'medium' | 'low';
		theme: string;
		count: number;
		avgUrgency: number;
		recommendation: string;
	}> {
		const themeGroups: Record<string, Feedback[]> = {};

		for (const feedback of feedbacks) {
			if (feedback.themes) {
				const themes = Array.isArray(feedback.themes) ? feedback.themes : JSON.parse(feedback.themes as any);
				for (const theme of themes) {
					if (!themeGroups[theme]) {
						themeGroups[theme] = [];
					}
					themeGroups[theme].push(feedback);
				}
			}
		}

		const actionItems = Object.entries(themeGroups).map(([theme, themeFeedback]) => {
			const urgencyScores = themeFeedback
				.filter(f => f.urgency_score !== undefined)
				.map(f => f.urgency_score!);
			const avgUrgency = urgencyScores.length > 0
				? urgencyScores.reduce((a, b) => a + b, 0) / urgencyScores.length
				: 0;

			const negativeCount = themeFeedback.filter(f => f.sentiment_label === 'negative').length;
			const negativeRatio = themeFeedback.length > 0 ? negativeCount / themeFeedback.length : 0;

			let priority: 'high' | 'medium' | 'low' = 'medium';
			if (avgUrgency >= 4 || negativeRatio > 0.5 || themeFeedback.length > 10) {
				priority = 'high';
			} else if (avgUrgency <= 2 && negativeRatio < 0.2) {
				priority = 'low';
			}

			let recommendation = '';
			if (negativeRatio > 0.5) {
				recommendation = `Address ${theme} issues immediately - ${Math.round(negativeRatio * 100)}% negative feedback`;
			} else if (avgUrgency >= 4) {
				recommendation = `High urgency ${theme} requests need immediate attention`;
			} else if (themeFeedback.length > 10) {
				recommendation = `High volume ${theme} feedback - consider prioritizing`;
			} else {
				recommendation = `Monitor ${theme} feedback trends`;
			}

			return {
				priority,
				theme,
				count: themeFeedback.length,
				avgUrgency: Math.round(avgUrgency * 100) / 100,
				recommendation
			};
		});

		return actionItems.sort((a, b) => {
			const priorityOrder = { high: 3, medium: 2, low: 1 };
			return priorityOrder[b.priority] - priorityOrder[a.priority];
		}).slice(0, 10);
	}

	static calculateAllMetrics(feedbacks: Feedback[], days: number = 30): PMMetrics {
		const recentFeedback = feedbacks.filter(f => {
			const daysAgo = Date.now() - (days * 24 * 60 * 60 * 1000);
			return f.created_at >= daysAgo;
		});

		return {
			happinessIndex: this.calculateHappinessIndex(recentFeedback),
			csatScore: this.calculateCSAT(recentFeedback),
			npsScore: this.calculateNPS(recentFeedback),
			retentionCohorts: this.calculateRetentionCohorts(recentFeedback),
			trends: this.calculateTrends(recentFeedback, days),
			priorityMatrix: this.calculatePriorityMatrix(recentFeedback),
			velocity: this.calculateVelocity(recentFeedback),
			sourcePerformance: this.calculateSourcePerformance(recentFeedback),
			actionItems: this.generateActionItems(recentFeedback)
		};
	}
}

