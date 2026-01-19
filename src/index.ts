/**
 * Feedback Aggregation and Analysis Tool
 * Built on Cloudflare Workers with AI-powered insights
 */

import { FeedbackDB, type Feedback } from './db';
import { FeedbackAI } from './ai';
import { getMockFeedbacks, generateRandomFeedback } from './mockData';
import { PMAnalytics } from './analytics';
import { FeedbackAIAgent } from './aiAgent';
import { EmailReportGenerator } from './email';

interface Env {
	DB: D1Database;
	FEEDBACK_CACHE: KVNamespace;
	FEEDBACK_VECTORIZE: VectorizeIndex;
	OPENAI_API_KEY?: string; // OpenAI API key from secrets
	SENDGRID_API_KEY?: string; // SendGrid API key for sending emails
	EMAIL_FROM?: string; // Email address to send from (e.g., noreply@yourdomain.com)
}

export default {
	async fetch(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
		const url = new URL(request.url);
		const path = url.pathname;

		// CORS headers
		const corsHeaders = {
			'Access-Control-Allow-Origin': '*',
			'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
			'Access-Control-Allow-Headers': 'Content-Type, Authorization',
		};

		if (request.method === 'OPTIONS') {
			return new Response(null, { headers: corsHeaders });
		}

		try {
			// API Routes
			if (path.startsWith('/api/')) {
				return handleAPI(request, env, ctx, corsHeaders);
			}

			// Serve static assets (dashboard) - handled by assets binding
			// Return 404 for non-API, non-asset routes
			return new Response('Not Found', { status: 404 });
		} catch (error) {
			console.error('Error:', error);
			return new Response(
				JSON.stringify({ error: 'Internal server error', message: error instanceof Error ? error.message : 'Unknown error' }),
				{
					status: 500,
					headers: { ...corsHeaders, 'Content-Type': 'application/json' }
				}
			);
		}
	},
} satisfies ExportedHandler<Env>;

async function handleAPI(
	request: Request,
	env: Env,
	ctx: ExecutionContext,
	corsHeaders: Record<string, string>
): Promise<Response> {
	const url = new URL(request.url);
	const path = url.pathname;
	const method = request.method;

	const db = new FeedbackDB(env.DB);
	const ai = new FeedbackAI(env.OPENAI_API_KEY || '');
	const aiAgent = new FeedbackAIAgent(env.OPENAI_API_KEY || '');

	// Initialize database schema on first request
	await db.initSchema();

	// GET /api/feedback - List feedback with optional filters
	if (path === '/api/feedback' && method === 'GET') {
		const limit = parseInt(url.searchParams.get('limit') || '50');
		const offset = parseInt(url.searchParams.get('offset') || '0');
		const source = url.searchParams.get('source') || undefined;
		const nocache = url.searchParams.get('nocache') === 'true'; // Allow bypassing cache

		// Check cache (unless nocache is set)
		if (!nocache) {
			const cacheKey = `feedback:${limit}:${offset}:${source || 'all'}`;
			const cached = await env.FEEDBACK_CACHE.get(cacheKey, 'json');
			if (cached) {
				return jsonResponse(cached, corsHeaders);
			}
		}

		const feedbacks = await db.getFeedback(limit, offset, source);
		
		// Cache for 60 seconds (unless nocache is set)
		if (!nocache) {
			const cacheKey = `feedback:${limit}:${offset}:${source || 'all'}`;
			ctx.waitUntil(env.FEEDBACK_CACHE.put(cacheKey, JSON.stringify(feedbacks), { expirationTtl: 60 }));
		}

		return jsonResponse(feedbacks, corsHeaders);
	}

	// GET /api/feedback/:id - Get single feedback
	if (path.match(/^\/api\/feedback\/[^/]+$/) && method === 'GET') {
		const id = path.split('/').pop()!;
		const feedback = await db.getFeedbackById(id);
		
		if (!feedback) {
			return jsonResponse({ error: 'Feedback not found' }, corsHeaders, 404);
		}

		return jsonResponse(feedback, corsHeaders);
	}

	// POST /api/feedback - Create new feedback (with AI analysis)
	if (path === '/api/feedback' && method === 'POST') {
		const body = await request.json() as Partial<Feedback>;
		
		if (!body.content || !body.source) {
			return jsonResponse({ error: 'Missing required fields: content, source' }, corsHeaders, 400);
		}

		const id = crypto.randomUUID();
		const now = Date.now();

		// Analyze with AI
		const analysis = await ai.analyzeFeedback(body.content, body.title);

		// Generate embedding for semantic search
		const embedding = await ai.generateEmbedding(body.content);
		let embeddingId: string | undefined;

		if (embedding.length > 0) {
			try {
				// Store in Vectorize
				embeddingId = id;
				await env.FEEDBACK_VECTORIZE.upsert([{
					id: embeddingId,
					values: embedding,
					metadata: {
						source: body.source,
						content: body.content.substring(0, 200) // Store snippet for metadata
					}
				}]);
			} catch (error) {
				console.error('Vectorize upsert error:', error);
			}
		}

		const feedback: Feedback = {
			id,
			source: body.source,
			title: body.title,
			content: body.content,
			author: body.author,
			url: body.url,
			created_at: body.created_at || now,
			sentiment_score: analysis.sentiment.score,
			sentiment_label: analysis.sentiment.label,
			urgency_score: analysis.urgency,
			value_score: analysis.value,
			themes: analysis.themes,
			summary: analysis.summary,
			embedding_id: embeddingId,
			metadata: body.metadata
		};

		await db.insertFeedback(feedback);

		// Invalidate cache by deleting relevant cache keys
		ctx.waitUntil(clearCache(env.FEEDBACK_CACHE, body.source));

		return jsonResponse(feedback, corsHeaders, 201);
	}

	// GET /api/stats - Get aggregated statistics
	if (path === '/api/stats' && method === 'GET') {
		const days = parseInt(url.searchParams.get('days') || '365'); // Default to 365 days to show all feedback
		const source = url.searchParams.get('source') || undefined;
		const nocache = url.searchParams.get('nocache') === 'true'; // Allow bypassing cache

		// Check cache (unless nocache is set)
		if (!nocache) {
			const cacheKey = `stats:${days}:${source || 'all'}`;
			const cached = await env.FEEDBACK_CACHE.get(cacheKey, 'json');
			if (cached) {
				return jsonResponse(cached, corsHeaders);
			}
		}

		const stats = await db.getStats(days, source);

		// Cache for 5 minutes (unless nocache is set)
		if (!nocache) {
			const cacheKey = `stats:${days}:${source || 'all'}`;
			ctx.waitUntil(env.FEEDBACK_CACHE.put(cacheKey, JSON.stringify(stats), { expirationTtl: 300 }));
		}

		return jsonResponse(stats, corsHeaders);
	}

	// POST /api/feedback/search - Text-based search for feedback
	if (path === '/api/feedback/search' && method === 'POST') {
		const body = await request.json() as { query: string; limit?: number };
		
		if (!body.query || body.query.trim().length === 0) {
			return jsonResponse({ error: 'Missing query parameter' }, corsHeaders, 400);
		}

		const limit = body.limit || 50;
		const results = await db.searchFeedback(body.query.trim(), limit);

		return jsonResponse(results, corsHeaders);
	}

	// POST /api/feedback/search-semantic - Semantic search for similar feedback (kept for backward compatibility)
	if (path === '/api/feedback/search-semantic' && method === 'POST') {
		const body = await request.json() as { query: string; limit?: number };
		
		if (!body.query) {
			return jsonResponse({ error: 'Missing query parameter' }, corsHeaders, 400);
		}

		const limit = body.limit || 5;
		const similarIds = await ai.findSimilarFeedback(body.query, env.FEEDBACK_VECTORIZE, limit);
		
		const feedbacks = await Promise.all(
			similarIds.map(id => db.getFeedbackById(id))
		);

		const results = feedbacks.filter((f): f is Feedback => f !== null);

		return jsonResponse(results, corsHeaders);
	}

	// POST /api/feedback/mock - Generate and insert mock feedback
	if (path === '/api/feedback/mock' && method === 'POST') {
		const body = await request.json() as { count?: number } | null;
		const count = body?.count || 5;

		const mockFeedbacks = getMockFeedbacks(count);
		const results = [];

		for (const mock of mockFeedbacks) {
			const id = crypto.randomUUID();
			const now = Date.now();

			// Analyze with AI
			const analysis = await ai.analyzeFeedback(mock.content, mock.title);

			// Generate embedding
			const embedding = await ai.generateEmbedding(mock.content);
			let embeddingId: string | undefined;

			if (embedding.length > 0) {
				try {
					embeddingId = id;
					await env.FEEDBACK_VECTORIZE.upsert([{
						id: embeddingId,
						values: embedding,
						metadata: {
							source: mock.source,
							content: mock.content.substring(0, 200)
						}
					}]);
				} catch (error) {
					console.error('Vectorize upsert error:', error);
				}
			}

			const feedback: Feedback = {
				id,
				source: mock.source,
				title: mock.title,
				content: mock.content,
				author: mock.author,
				url: mock.url,
				created_at: now,
				sentiment_score: analysis.sentiment.score,
				sentiment_label: analysis.sentiment.label,
				urgency_score: analysis.urgency,
				value_score: analysis.value,
				themes: analysis.themes,
				summary: analysis.summary,
				embedding_id: embeddingId,
				metadata: {}
			};

			await db.insertFeedback(feedback);
			results.push(feedback);
		}

		// Invalidate cache
		ctx.waitUntil(clearCache(env.FEEDBACK_CACHE));

		return jsonResponse({ count: results.length, feedbacks: results }, corsHeaders, 201);
	}

	// GET /api/pm-metrics - Get Product Manager metrics
	if (path === '/api/pm-metrics' && method === 'GET') {
		const days = parseInt(url.searchParams.get('days') || '30');
		const nocache = url.searchParams.get('nocache') === 'true';

		// Check cache
		if (!nocache) {
			const cacheKey = `pm-metrics:${days}`;
			const cached = await env.FEEDBACK_CACHE.get(cacheKey, 'json');
			if (cached) {
				return jsonResponse(cached, corsHeaders);
			}
		}

		// Get all feedback for the period
		const cutoffDate = Date.now() - (days * 24 * 60 * 60 * 1000);
		const allFeedback = await db.getFeedback(1000, 0); // Get up to 1000 for analysis
		const recentFeedback = allFeedback.filter(f => f.created_at >= cutoffDate);

		// Calculate PM metrics
		const metrics = PMAnalytics.calculateAllMetrics(recentFeedback, days);

		// Cache for 5 minutes
		if (!nocache) {
			const cacheKey = `pm-metrics:${days}`;
			ctx.waitUntil(env.FEEDBACK_CACHE.put(cacheKey, JSON.stringify(metrics), { expirationTtl: 300 }));
		}

		return jsonResponse(metrics, corsHeaders);
	}

	// POST /api/ai-agent/ask - Ask the AI agent a question about feedback
	if (path === '/api/ai-agent/ask' && method === 'POST') {
		const body = await request.json() as { question: string; days?: number };
		
		if (!body.question) {
			return jsonResponse({ error: 'Missing question parameter' }, corsHeaders, 400);
		}

		const days = body.days || 30;
		const cutoffDate = Date.now() - (days * 24 * 60 * 60 * 1000);
		const allFeedback = await db.getFeedback(1000, 0);
		const recentFeedback = allFeedback.filter(f => f.created_at >= cutoffDate);

		const metrics = PMAnalytics.calculateAllMetrics(recentFeedback, days);
		const response = await aiAgent.askQuestion(body.question, recentFeedback, metrics);

		return jsonResponse(response, corsHeaders);
	}

	// GET /api/ai-agent/daily-report - Get AI-generated daily report
	if (path === '/api/ai-agent/daily-report' && method === 'GET') {
		const allFeedback = await db.getFeedback(1000, 0);
		const metrics = PMAnalytics.calculateAllMetrics(allFeedback, 1);
		const report = await aiAgent.generateDailyReport(allFeedback, metrics);

		return jsonResponse(report, corsHeaders);
	}

	// GET /api/ai-agent/weekly-report - Get AI-generated weekly report
	if (path === '/api/ai-agent/weekly-report' && method === 'GET') {
		const allFeedback = await db.getFeedback(1000, 0);
		const metrics = PMAnalytics.calculateAllMetrics(allFeedback, 7);
		const report = await aiAgent.generateWeeklyReport(allFeedback, metrics);

		return jsonResponse(report, corsHeaders);
	}

	// POST /api/ai-agent/send-to-slack - Send daily report to Slack
	if (path === '/api/ai-agent/send-to-slack' && method === 'POST') {
		const body = await request.json() as { webhook_url?: string };
		
		const allFeedback = await db.getFeedback(1000, 0);
		const metrics = PMAnalytics.calculateAllMetrics(allFeedback, 1);
		const report = await aiAgent.generateDailyReport(allFeedback, metrics);
		const slackMessage = aiAgent.formatForSlack(report);

		if (body.webhook_url) {
			try {
				// Send to Slack webhook
				const slackResponse = await fetch(body.webhook_url, {
					method: 'POST',
					headers: { 'Content-Type': 'application/json' },
					body: JSON.stringify({ text: slackMessage })
				});

				if (slackResponse.ok) {
					return jsonResponse({ 
						success: true, 
						message: 'Report sent to Slack',
						report 
					}, corsHeaders);
				} else {
					return jsonResponse({ 
						success: false, 
						error: 'Failed to send to Slack',
						report,
						slackMessage 
					}, corsHeaders, 500);
				}
			} catch (error) {
				return jsonResponse({ 
					success: false, 
					error: 'Error sending to Slack',
					report,
					slackMessage 
				}, corsHeaders, 500);
			}
		}

		// Return formatted message if no webhook
		return jsonResponse({ 
			report,
			slackMessage,
			note: 'Provide webhook_url to automatically send to Slack'
		}, corsHeaders);
	}

	// POST /api/ai-agent/send-to-discord - Send daily report to Discord
	if (path === '/api/ai-agent/send-to-discord' && method === 'POST') {
		const body = await request.json() as { webhook_url?: string };
		
		const allFeedback = await db.getFeedback(1000, 0);
		const metrics = PMAnalytics.calculateAllMetrics(allFeedback, 1);
		const report = await aiAgent.generateDailyReport(allFeedback, metrics);
		const discordMessage = aiAgent.formatForDiscord(report);

		if (body.webhook_url) {
			try {
				// Send to Discord webhook
				const discordResponse = await fetch(body.webhook_url, {
					method: 'POST',
					headers: { 'Content-Type': 'application/json' },
					body: JSON.stringify({ content: discordMessage })
				});

				if (discordResponse.ok) {
					return jsonResponse({ 
						success: true, 
						message: 'Report sent to Discord',
						report 
					}, corsHeaders);
				} else {
					return jsonResponse({ 
						success: false, 
						error: 'Failed to send to Discord',
						report,
						discordMessage 
					}, corsHeaders, 500);
				}
			} catch (error) {
				return jsonResponse({ 
					success: false, 
					error: 'Error sending to Discord',
					report,
					discordMessage 
				}, corsHeaders, 500);
			}
		}

		// Return formatted message if no webhook
		return jsonResponse({ 
			report,
			discordMessage,
			note: 'Provide webhook_url to automatically send to Discord'
		}, corsHeaders);
	}

	// POST /api/email/send-report - Send email report
	if (path === '/api/email/send-report' && method === 'POST') {
		const body = await request.json() as { email: string; days?: number };
		
		if (!body.email || !body.email.includes('@')) {
			return jsonResponse({ error: 'Valid email address required' }, corsHeaders, 400);
		}

		try {
			// Get all feedback and metrics
			const days = body.days || 30;
			const cutoffDate = Date.now() - (days * 24 * 60 * 60 * 1000);
			const allFeedback = await db.getFeedback(1000, 0);
			const recentFeedback = allFeedback.filter(f => f.created_at >= cutoffDate);

			const metrics = PMAnalytics.calculateAllMetrics(recentFeedback, days);
			const emailReport = EmailReportGenerator.generateEmailReport(allFeedback, metrics, body.email);

			// Send email using SendGrid
			if (env.SENDGRID_API_KEY && env.EMAIL_FROM) {
				try {
					const sendgridResponse = await fetch('https://api.sendgrid.com/v3/mail/send', {
						method: 'POST',
						headers: {
							'Authorization': `Bearer ${env.SENDGRID_API_KEY}`,
							'Content-Type': 'application/json'
						},
						body: JSON.stringify({
							personalizations: [{
								to: [{ email: body.email }],
								subject: emailReport.subject
							}],
							from: { email: env.EMAIL_FROM, name: 'Feedback Analyzer' },
							reply_to: { email: 'somiyasharma451@gmail.com', name: 'Feedback Team' },
							subject: emailReport.subject,
							content: [
								{
									type: 'text/plain',
									value: emailReport.text
								},
								{
									type: 'text/html',
									value: emailReport.html
								}
							]
						})
					});

					if (sendgridResponse.ok) {
						return jsonResponse({
							success: true,
							message: 'Email sent successfully via SendGrid!',
							to: body.email,
							service: 'SendGrid',
							email: emailReport // Include email content for preview
						}, corsHeaders);
					} else {
						const errorText = await sendgridResponse.text();
						console.error('SendGrid API error:', errorText);
						return jsonResponse({
							success: false,
							error: 'Failed to send email via SendGrid',
							details: errorText,
							email: emailReport, // Still return email for preview
							note: 'Check SendGrid API key and configuration.'
						}, corsHeaders, 500);
					}
				} catch (sendgridError) {
					console.error('SendGrid API error:', sendgridError);
					return jsonResponse({
						success: false,
						error: 'Network error sending email via SendGrid',
						message: sendgridError instanceof Error ? sendgridError.message : 'Unknown error',
						email: emailReport, // Still return email for preview
						note: 'Network error occurred. Email content available for preview.'
					}, corsHeaders, 500);
				}
			}

			// If Resend is not configured or failed, return email content for preview
			return jsonResponse({
				success: true,
				message: 'Email report generated (preview mode)',
				email: emailReport,
				note: env.RESEND_API_KEY 
					? 'Email sending failed. Check Resend API key configuration.'
					: 'Email content ready. Set RESEND_API_KEY and EMAIL_FROM secrets to enable sending. See EMAIL_SETUP.md for instructions.'
			}, corsHeaders);

		} catch (error) {
			console.error('Email report error:', error);
			return jsonResponse({ 
				error: 'Failed to generate email report',
				message: error instanceof Error ? error.message : 'Unknown error'
			}, corsHeaders, 500);
		}
	}

	// GET /api/health - Health check
	if (path === '/api/health' && method === 'GET') {
		return jsonResponse({ status: 'ok', timestamp: Date.now() }, corsHeaders);
	}

	return jsonResponse({ error: 'Not found' }, corsHeaders, 404);
}

function jsonResponse(data: any, corsHeaders: Record<string, string>, status: number = 200): Response {
	return new Response(JSON.stringify(data), {
		status,
		headers: {
			...corsHeaders,
			'Content-Type': 'application/json',
		},
	});
}

async function clearCache(kv: KVNamespace, source?: string): Promise<void> {
	// Clear feedback list caches
	const patterns = [
		'feedback:50:0:all',
		'feedback:50:0:*',
		`feedback:50:0:${source || 'all'}`,
		'stats:365:all',
		'stats:7:all',
		'stats:*:*'
	];
	
	// Try to delete common cache keys (this is best effort)
	for (const pattern of patterns) {
		try {
			// Note: KV doesn't support wildcard deletion, so we delete specific keys
			// In production, you'd maintain a list of cache keys
			await kv.delete(pattern).catch(() => {}); // Ignore errors if key doesn't exist
		} catch (e) {
			// Ignore errors
		}
	}
}
