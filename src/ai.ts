/**
 * AI-powered feedback analysis using OpenAI API
 */

export interface AIAnalysis {
	sentiment: {
		score: number; // -1 to 1
		label: 'positive' | 'neutral' | 'negative';
	};
	urgency: number; // 1-5
	value: number; // 1-5
	themes: string[];
	summary: string;
}

export class FeedbackAI {
	constructor(private openaiApiKey: string) {}

	async analyzeFeedback(content: string, title?: string): Promise<AIAnalysis> {
		const fullText = title ? `${title}\n\n${content}` : content;

		// Check if OpenAI API key is available
		if (!this.openaiApiKey) {
			console.warn('OpenAI API key not configured, using fallback analysis');
			return this.fallbackAnalysis(fullText);
		}

		const prompt = `Analyze the following customer feedback and provide a structured analysis in JSON format.

Feedback:
${fullText}

Provide a JSON response with the following structure:
{
  "sentiment": {
    "score": <number between -1 and 1, where -1 is very negative and 1 is very positive>,
    "label": "<positive|neutral|negative>"
  },
  "urgency": <number between 1 and 5, where 1 is low priority and 5 is critical>,
  "value": <number between 1 and 5, where 1 is low business value and 5 is high business value>,
  "themes": [<array of 3-5 key themes or topics mentioned, e.g., "performance", "UI/UX", "pricing">],
  "summary": "<a concise 2-3 sentence summary of the feedback>"
}

Only return valid JSON, no additional text.`;

		try {
			const response = await fetch('https://api.openai.com/v1/chat/completions', {
				method: 'POST',
				headers: {
					'Content-Type': 'application/json',
					'Authorization': `Bearer ${this.openaiApiKey}`
				},
				body: JSON.stringify({
					model: 'gpt-4o-mini', // Using gpt-4o-mini for cost efficiency, can change to gpt-4o for better results
					messages: [
						{
							role: 'system',
							content: 'You are a product feedback analyst. Always respond with valid JSON only, no additional text.'
						},
						{
							role: 'user',
							content: prompt
						}
					],
					max_tokens: 500,
					temperature: 0.3,
					response_format: { type: 'json_object' } // Force JSON response
				})
			});

			if (!response.ok) {
				const errorData = await response.text();
				console.error('OpenAI API error:', response.status, errorData);
				throw new Error(`OpenAI API error: ${response.status}`);
			}

			const data = await response.json();
			const responseText = data.choices?.[0]?.message?.content || '';
			
			if (!responseText) {
				throw new Error('No content in OpenAI response');
			}

			// Parse JSON response
			const analysis = JSON.parse(responseText) as AIAnalysis;

			// Validate and normalize the response
			return {
				sentiment: {
					score: Math.max(-1, Math.min(1, analysis.sentiment?.score || 0)),
					label: analysis.sentiment?.label || 'neutral'
				},
				urgency: Math.max(1, Math.min(5, Math.round(analysis.urgency || 3))),
				value: Math.max(1, Math.min(5, Math.round(analysis.value || 3))),
				themes: Array.isArray(analysis.themes) ? analysis.themes.slice(0, 5) : [],
				summary: analysis.summary || 'No summary available.'
			};
		} catch (error) {
			console.error('OpenAI analysis error:', error);
			// Fallback to keyword-based sentiment analysis
			return this.fallbackAnalysis(fullText);
		}
	}

	private fallbackAnalysis(text: string): AIAnalysis {
		const lowerText = text.toLowerCase();
		
		// Simple keyword-based sentiment analysis
		const positiveWords = ['love', 'amazing', 'great', 'excellent', 'awesome', 'fantastic', 'wonderful', 'perfect', 'good', 'best', 'happy', 'pleased', 'satisfied', 'thanks', 'thank you', 'appreciate'];
		const negativeWords = ['hate', 'terrible', 'awful', 'bad', 'worst', 'horrible', 'frustrated', 'disappointed', 'angry', 'upset', 'broken', 'error', 'bug', 'issue', 'problem', 'fail', 'slow'];
		const urgentWords = ['critical', 'urgent', 'immediate', 'emergency', 'broken', 'down', 'outage', 'blocking', 'cannot', 'unable'];
		const valueWords = ['feature', 'enhancement', 'improvement', 'suggestion', 'request', 'need', 'important', 'essential'];
		
		let positiveCount = 0;
		let negativeCount = 0;
		let urgencyScore = 2;
		let valueScore = 3;
		
		for (const word of positiveWords) {
			if (lowerText.includes(word)) positiveCount++;
		}
		for (const word of negativeWords) {
			if (lowerText.includes(word)) negativeCount++;
		}
		for (const word of urgentWords) {
			if (lowerText.includes(word)) {
				urgencyScore = Math.min(5, urgencyScore + 2);
			}
		}
		for (const word of valueWords) {
			if (lowerText.includes(word)) {
				valueScore = Math.min(5, valueScore + 1);
			}
		}
		
		// Determine sentiment
		let sentimentScore = 0;
		let sentimentLabel: 'positive' | 'neutral' | 'negative' = 'neutral';
		
		if (positiveCount > negativeCount) {
			sentimentScore = Math.min(1, 0.3 + (positiveCount - negativeCount) * 0.2);
			sentimentLabel = 'positive';
		} else if (negativeCount > positiveCount) {
			sentimentScore = Math.max(-1, -0.3 - (negativeCount - positiveCount) * 0.2);
			sentimentLabel = 'negative';
		}
		
		// Extract basic themes
		const themes: string[] = [];
		if (lowerText.includes('performance') || lowerText.includes('slow') || lowerText.includes('speed') || lowerText.includes('latency') || lowerText.includes('fast')) themes.push('performance');
		if (lowerText.includes('ui') || lowerText.includes('ux') || lowerText.includes('interface') || lowerText.includes('design') || lowerText.includes('dashboard') || lowerText.includes('page')) themes.push('UI/UX');
		if (lowerText.includes('api') || lowerText.includes('endpoint') || lowerText.includes('rate limit') || lowerText.includes('429')) themes.push('API');
		if (lowerText.includes('bug') || lowerText.includes('error') || lowerText.includes('issue') || lowerText.includes('broken') || lowerText.includes('crash')) themes.push('bugs');
		if (lowerText.includes('feature') || lowerText.includes('request') || lowerText.includes('enhancement') || lowerText.includes('suggestion')) themes.push('feature request');
		if (lowerText.includes('pricing') || lowerText.includes('cost') || lowerText.includes('price') || lowerText.includes('billing')) themes.push('pricing');
		if (lowerText.includes('database') || lowerText.includes('d1') || lowerText.includes('sql')) themes.push('database');
		if (lowerText.includes('deploy') || lowerText.includes('deployment') || lowerText.includes('build')) themes.push('deployment');
		if (lowerText.includes('documentation') || lowerText.includes('docs') || lowerText.includes('guide')) themes.push('documentation');
		if (lowerText.includes('ai') || lowerText.includes('workers ai') || lowerText.includes('model')) themes.push('AI');
		if (themes.length === 0) themes.push('general');
		
		// Generate simple summary
		const summary = text.length > 150 ? text.substring(0, 150) + '...' : text;
		
		return {
			sentiment: {
				score: sentimentScore,
				label: sentimentLabel
			},
			urgency: urgencyScore,
			value: valueScore,
			themes: themes.slice(0, 5),
			summary: summary
		};
	}

	async generateEmbedding(text: string): Promise<number[]> {
		try {
			// Use OpenAI embeddings API
			if (!this.openaiApiKey) {
				console.warn('OpenAI API key not configured, skipping embedding');
				return [];
			}

			const response = await fetch('https://api.openai.com/v1/embeddings', {
				method: 'POST',
				headers: {
					'Content-Type': 'application/json',
					'Authorization': `Bearer ${this.openaiApiKey}`
				},
				body: JSON.stringify({
					model: 'text-embedding-3-small', // Using small model for cost efficiency
					input: text
				})
			});

			if (!response.ok) {
				const errorData = await response.text();
				console.error('OpenAI Embeddings API error:', response.status, errorData);
				return [];
			}

			const data = await response.json();
			const embedding = data.data?.[0]?.embedding;

			if (Array.isArray(embedding) && embedding.length > 0) {
				return embedding;
			}
			
			return [];
		} catch (error) {
			console.error('Embedding generation error:', error);
			return [];
		}
	}

	async findSimilarFeedback(query: string, vectorize: VectorizeIndex, limit: number = 5): Promise<string[]> {
		try {
			// Generate embedding for the query
			const queryEmbedding = await this.generateEmbedding(query);
			
			if (queryEmbedding.length === 0) {
				return [];
			}

			// Search for similar vectors
			const matches = await vectorize.query(queryEmbedding, {
				topK: limit,
				returnMetadata: true
			});

			return matches.map(match => match.id);
		} catch (error) {
			console.error('Vector search error:', error);
			return [];
		}
	}
}

