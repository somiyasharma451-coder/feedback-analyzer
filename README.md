# Feedback Analyzer - Cloudflare Workers

A comprehensive feedback aggregation and analysis tool built on Cloudflare's Developer Platform. This tool helps product managers aggregate feedback from multiple sources (Support Tickets, Discord, GitHub, Twitter, Email, Forums) and derive meaningful insights using AI-powered analysis.

## 🚀 Features

- **Multi-Source Aggregation**: Collect feedback from Support, GitHub, Discord, Twitter, Email, and Community Forums
- **AI-Powered Analysis**: 
  - Sentiment analysis (positive/neutral/negative)
  - Urgency scoring (1-5 scale)
  - Business value assessment (1-5 scale)
  - Automatic theme extraction
  - Intelligent summarization
- **Semantic Search**: Find similar feedback using AI-powered vector search
- **Real-time Dashboard**: Beautiful, modern UI with real-time statistics and filtering
- **Performance Optimized**: KV caching for fast response times
- **Scalable Architecture**: Built on Cloudflare's edge network

## 🏗️ Architecture

### Cloudflare Products Used

1. **Cloudflare Workers** - Serverless runtime for the API and static asset serving
2. **D1 Database** - Serverless SQL database for storing feedback entries and metadata
3. **Workers AI** - AI inference for sentiment analysis, summarization, and embeddings
4. **Vectorize (AI Search)** - Vector database for semantic search of similar feedback
5. **KV (Key-Value Storage)** - High-performance caching layer for API responses

### Architecture Diagram

```
┌─────────────────┐
│   Web Browser   │
│   (Dashboard)   │
└────────┬────────┘
         │
         │ HTTP/HTTPS
         │
┌────────▼─────────────────────────────────────┐
│         Cloudflare Workers                   │
│  ┌──────────────────────────────────────┐   │
│  │  API Endpoints                        │   │
│  │  - GET /api/feedback                 │   │
│  │  - POST /api/feedback                │   │
│  │  - GET /api/stats                    │   │
│  │  - POST /api/feedback/search         │   │
│  └──────────────────────────────────────┘   │
│                                               │
│  ┌──────────────┐  ┌──────────────┐         │
│  │  Workers AI  │  │   Vectorize  │         │
│  │  - Llama 3.1 │  │  (AI Search) │         │
│  │  - Embeddings│  │              │         │
│  └──────┬───────┘  └──────┬───────┘         │
│         │                  │                 │
└─────────┼──────────────────┼─────────────────┘
          │                  │
          │                  │
┌─────────▼──────────┐  ┌───▼──────────────┐
│   D1 Database      │  │   KV Cache        │
│   - Feedback       │  │   - API Responses │
│   - Statistics     │  │   - Stats Cache   │
└────────────────────┘  └──────────────────┘
```

### Data Flow

1. **Feedback Ingestion**:
   - User submits feedback via API or dashboard
   - Worker receives request and validates input
   - Feedback is sent to Workers AI for analysis
   - AI generates sentiment, urgency, value scores, themes, and summary
   - Embedding is generated and stored in Vectorize
   - Feedback and analysis results are stored in D1
   - Cache is invalidated

2. **Feedback Retrieval**:
   - User requests feedback list
   - Worker checks KV cache first
   - If cache miss, queries D1 database
   - Results are cached in KV for 60 seconds
   - Response is returned to client

3. **Semantic Search**:
   - User provides search query
   - Query is converted to embedding using Workers AI
   - Vectorize performs similarity search
   - Matching feedback IDs are retrieved
   - Full feedback records are fetched from D1
   - Results are returned to client

4. **Statistics Aggregation**:
   - User requests statistics
   - Worker checks KV cache (5-minute TTL)
   - If cache miss, queries D1 and aggregates data
   - Results include sentiment breakdown, urgency/value averages, top themes
   - Results are cached and returned

## 📁 Project Structure

```
feedback-analyzer/
├── src/
│   ├── index.ts          # Main Worker entry point with API routes
│   ├── db.ts             # D1 database utilities and schema
│   ├── ai.ts             # Workers AI integration for analysis
│   └── mockData.ts       # Mock data generator for demos
├── public/
│   └── index.html        # Dashboard UI
├── schema.sql            # D1 database schema
├── wrangler.jsonc        # Cloudflare Workers configuration
└── README.md             # This file
```

## 🛠️ Setup Instructions

### Prerequisites

- Node.js 18+ and npm
- Cloudflare account
- Wrangler CLI (installed via npm)

### Step 1: Install Dependencies

```bash
npm install
```

### Step 2: Create Cloudflare Resources

#### Create D1 Database

```bash
npx wrangler d1 create feedback-db
```

Copy the `database_id` from the output and update `wrangler.jsonc`:

```jsonc
"d1_databases": [
  {
    "binding": "DB",
    "database_name": "feedback-db",
    "database_id": "YOUR_DATABASE_ID_HERE"
  }
]
```

#### Create KV Namespace

```bash
npx wrangler kv:namespace create FEEDBACK_CACHE
```

Copy the `id` from the output and update `wrangler.jsonc`:

```jsonc
"kv_namespaces": [
  {
    "binding": "FEEDBACK_CACHE",
    "id": "YOUR_KV_ID_HERE"
  }
]
```

#### Create Vectorize Index

```bash
npx wrangler vectorize create feedback-index --dimensions=768 --metric=cosine
```

Update `wrangler.jsonc`:

```jsonc
"vectorize": [
  {
    "binding": "FEEDBACK_VECTORIZE",
    "index_name": "feedback-index"
  }
]
```

### Step 3: Initialize Database Schema

```bash
npx wrangler d1 execute feedback-db --file=./schema.sql
```

### Step 4: Deploy

```bash
npm run deploy
```

Your application will be available at `https://feedback-analyzer.YOUR_SUBDOMAIN.workers.dev`

## 📊 API Endpoints

### GET /api/feedback
Retrieve feedback entries with optional filtering.

**Query Parameters:**
- `limit` (optional): Number of results (default: 50)
- `offset` (optional): Pagination offset (default: 0)
- `source` (optional): Filter by source (support, github, discord, twitter, email, forum)

**Response:**
```json
[
  {
    "id": "uuid",
    "source": "github",
    "title": "Feature Request",
    "content": "...",
    "sentiment_score": 0.8,
    "sentiment_label": "positive",
    "urgency_score": 3,
    "value_score": 4,
    "themes": ["feature", "ui"],
    "summary": "AI-generated summary",
    "created_at": 1234567890
  }
]
```

### POST /api/feedback
Create a new feedback entry with AI analysis.

**Request Body:**
```json
{
  "source": "github",
  "title": "Optional title",
  "content": "Feedback content",
  "author": "Optional author",
  "url": "Optional URL"
}
```

### GET /api/stats
Get aggregated statistics.

**Query Parameters:**
- `days` (optional): Number of days to analyze (default: 7)
- `source` (optional): Filter by source

**Response:**
```json
{
  "total": 100,
  "bySentiment": {
    "positive": 60,
    "neutral": 20,
    "negative": 20
  },
  "avgUrgency": 3.2,
  "avgValue": 3.8,
  "topThemes": [
    { "theme": "performance", "count": 15 },
    { "theme": "ui/ux", "count": 12 }
  ],
  "bySource": {
    "github": 40,
    "support": 30,
    "discord": 30
  }
}
```

### POST /api/feedback/search
Semantic search for similar feedback.

**Request Body:**
```json
{
  "query": "API rate limiting issues",
  "limit": 5
}
```

### POST /api/feedback/mock
Generate mock feedback entries for demonstration.

**Request Body:**
```json
{
  "count": 5
}
```

## 🎨 Dashboard Features

- **Real-time Statistics**: View total feedback, sentiment breakdown, and urgency metrics
- **Source Filtering**: Filter feedback by source (Support, GitHub, Discord, Twitter, Email, Forum)
- **Semantic Search**: Find similar feedback using natural language queries
- **AI Insights**: Each feedback entry includes:
  - Sentiment analysis
  - Urgency and value scores
  - Extracted themes
  - AI-generated summary
- **Modern UI**: Beautiful, responsive design with dark theme

## 🔧 Development

### Local Development

```bash
npm run dev
```

This starts a local development server at `http://localhost:8787`

### Type Generation

After updating bindings in `wrangler.jsonc`, regenerate types:

```bash
npm run cf-typegen
```

## 📝 Notes

- **Mock Data**: The application includes a mock data generator for demonstration purposes. In production, you would integrate with actual feedback sources.
- **AI Models**: Uses Llama 3.1 8B for analysis and BGE-base-en-v1.5 for embeddings. These are subject to Cloudflare's Workers AI availability.
- **Caching**: KV cache is used to improve performance. Cache TTLs are:
  - Feedback list: 60 seconds
  - Statistics: 5 minutes
- **Vectorize**: Semantic search requires embeddings to be generated and stored. This happens automatically when feedback is added.

## 🚀 Deployment

The application is deployed to Cloudflare Workers, which provides:
- Global edge deployment
- Automatic scaling
- Zero cold starts
- Built-in DDoS protection

## 📄 License

This project is created for the Cloudflare Product Manager Intern assignment.

