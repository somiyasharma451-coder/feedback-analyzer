/**
 * Mock data generator for demonstration purposes
 */

export interface MockFeedbackInput {
	source: string;
	title?: string;
	content: string;
	author?: string;
	url?: string;
}

const mockFeedbacks: MockFeedbackInput[] = [
	{
		source: 'support',
		title: 'API Rate Limiting Issue',
		content: 'We are experiencing frequent 429 errors when making API requests. The rate limits seem too restrictive for our use case. We need higher limits or a way to request an increase.',
		author: 'api-user-123',
		url: 'https://support.cloudflare.com/tickets/12345'
	},
	{
		source: 'github',
		title: 'Feature Request: Custom Error Pages',
		content: 'It would be great if we could customize error pages (404, 500, etc.) directly from the dashboard without needing to write Workers code. This is a common need for many users.',
		author: 'github-user',
		url: 'https://github.com/cloudflare/workers/issues/456'
	},
	{
		source: 'discord',
		content: 'The new Workers AI features are amazing! The latency is super low and the pricing is reasonable. Great work team!',
		author: 'discord-user#1234'
	},
	{
		source: 'twitter',
		content: 'Frustrated with Cloudflare Workers deployment times. Takes forever to deploy even small changes. @CloudflareDev please fix this!',
		author: '@twitteruser',
		url: 'https://twitter.com/user/status/123456'
	},
	{
		source: 'email',
		title: 'Billing Question',
		content: 'I noticed a charge on my account that I don\'t recognize. Can someone help me understand what this is for?',
		author: 'customer@example.com'
	},
	{
		source: 'forum',
		title: 'D1 Database Connection Issues',
		content: 'Having trouble connecting to D1 database from Workers. Getting connection timeout errors intermittently. This is affecting our production application.',
		author: 'forum-user',
		url: 'https://community.cloudflare.com/t/d1-connection-issues/789'
	},
	{
		source: 'support',
		title: 'Workers AI Model Availability',
		content: 'When will Llama 3.2 be available on Workers AI? We are waiting for this model for our application.',
		author: 'ai-developer',
		url: 'https://support.cloudflare.com/tickets/12346'
	},
	{
		source: 'github',
		title: 'Bug: KV namespace binding not working',
		content: 'KV namespace binding is not working in my Worker. The binding shows as undefined. This is blocking our deployment.',
		author: 'github-contributor',
		url: 'https://github.com/cloudflare/workers/issues/457'
	},
	{
		source: 'discord',
		content: 'Love the new R2 integration! Makes it so easy to store and serve files. The documentation was clear too.',
		author: 'discord-user#5678'
	},
	{
		source: 'twitter',
		content: 'Just migrated our entire stack to Cloudflare Workers. The performance improvement is incredible! 🚀',
		author: '@happydev',
		url: 'https://twitter.com/happydev/status/123457'
	},
	{
		source: 'email',
		title: 'Feature Request: Better Monitoring',
		content: 'We need better observability for Workers. More detailed metrics, custom dashboards, and alerting would be very helpful.',
		author: 'ops-team@company.com'
	},
	{
		source: 'forum',
		title: 'Workflows Documentation',
		content: 'The Workflows documentation could be more comprehensive. It\'s hard to understand how to handle errors and retries.',
		author: 'forum-member',
		url: 'https://community.cloudflare.com/t/workflows-docs/790'
	},
	{
		source: 'support',
		title: 'Critical: Service Outage',
		content: 'Our Workers are returning 500 errors for the past hour. This is affecting all our customers. Need immediate assistance!',
		author: 'urgent-user',
		url: 'https://support.cloudflare.com/tickets/12347'
	},
	{
		source: 'github',
		title: 'Enhancement: TypeScript Support',
		content: 'Would love to see better TypeScript support in the Workers runtime. Some types are missing or incorrect.',
		author: 'ts-developer',
		url: 'https://github.com/cloudflare/workers/issues/458'
	},
	{
		source: 'discord',
		content: 'The pricing for Workers AI is very competitive. Much better than other providers we\'ve tried.',
		author: 'discord-user#9012'
	}
];

export function getMockFeedbacks(count?: number): MockFeedbackInput[] {
	if (count) {
		// Repeat and shuffle to get desired count
		const repeated = [];
		while (repeated.length < count) {
			repeated.push(...mockFeedbacks);
		}
		return repeated.slice(0, count).sort(() => Math.random() - 0.5);
	}
	return mockFeedbacks;
}

export function generateRandomFeedback(): MockFeedbackInput {
	const sources = ['support', 'github', 'discord', 'twitter', 'email', 'forum'];
	const source = sources[Math.floor(Math.random() * sources.length)];
	
	const templates = [
		{
			title: 'Performance Issue',
			content: 'We are experiencing slow response times on our Workers. The latency has increased significantly in the past week.'
		},
		{
			title: 'Feature Request',
			content: 'It would be great to have a feature that allows us to schedule Workers to run at specific times.'
		},
		{
			content: 'Great product! Really enjoying using Cloudflare Workers for our backend.'
		},
		{
			title: 'Bug Report',
			content: 'Found a bug where Workers AI responses are sometimes truncated. This happens randomly.'
		},
		{
			content: 'The documentation is excellent and very helpful. Thanks for the great resources!'
		}
	];

	const template = templates[Math.floor(Math.random() * templates.length)];
	return {
		source,
		...template,
		author: `${source}-user-${Math.floor(Math.random() * 10000)}`
	};
}

