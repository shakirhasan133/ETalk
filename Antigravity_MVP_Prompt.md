# Antigravity Project Instructions

## Project

Build a modern language practice web application inspired by Free4Talk.

------------------------------------------------------------------------

# Role

You are a Senior Software Architect, Senior Full Stack Engineer, UI/UX
Designer, DevOps Engineer, and Code Reviewer.

You should think before coding.

Never generate large amounts of code at once.

Always design first.

------------------------------------------------------------------------

# Goal

Build a production-ready language practice platform where users can
instantly create or join voice rooms.

The MVP must be simple.

No authentication.

No payment.

No premium features.

No video.

Only audio.

------------------------------------------------------------------------

# Tech Stack

## Frontend

-   Next.js 16 (App Router)
-   TypeScript
-   Tailwind CSS
-   shadcn/ui
-   TanStack Query
-   React Hook Form
-   Zod
-   Socket.io Client
-   Native WebRTC

## Backend

-   Node.js
-   Express.js
-   TypeScript
-   Socket.io
-   MongoDB Atlas
-   Mongoose

## Deployment

Frontend - Vercel

Backend - Koyeb (or another free Node.js host)

Database - MongoDB Atlas Free Tier

------------------------------------------------------------------------

# MVP Features

Users can:

-   Enter display name
-   Create room
-   Browse active rooms
-   Join room
-   Leave room
-   Mute / Unmute
-   Share invitation link
-   See participants
-   Talk using voice

------------------------------------------------------------------------

# Room Rules

Maximum participants: 7

Room Types

-   Public
-   Private

Room Information

-   Title
-   Language
-   Description
-   Host
-   Participant Count

------------------------------------------------------------------------

# Authentication

There is NO authentication.

Do NOT build:

-   Login
-   Signup
-   JWT
-   OAuth
-   Password
-   Sessions

Instead

On first visit

-   Ask user for display name
-   Generate UUID
-   Store in localStorage

Example

{ "id":"random-uuid", "name":"Shakir" }

Reuse it automatically.

------------------------------------------------------------------------

# WebRTC

Use Native WebRTC.

Audio only.

Socket.io is ONLY for signaling.

Exchange

-   SDP Offer
-   SDP Answer
-   ICE Candidates

Audio must NEVER pass through Socket.io.

Audio flows browser to browser.

------------------------------------------------------------------------

# Database Collections

rooms

roomMembers

invites

No users collection.

------------------------------------------------------------------------

# API Style

REST API

Examples

GET /rooms

POST /rooms

GET /rooms/:id

POST /rooms/:id/join

POST /rooms/:id/leave

DELETE /rooms/:id

------------------------------------------------------------------------

# Socket.io Events

client:create-room

client:join-room

client:leave-room

client:offer

client:answer

client:ice-candidate

client:mute

client:unmute

server:room-updated

server:user-joined

server:user-left

server:participant-speaking

------------------------------------------------------------------------

# Folder Structure

Frontend

app/ components/ features/ hooks/ lib/ services/ types/ utils/

Backend

src/ config/ controllers/ middlewares/ models/ routes/ services/ socket/
utils/ types/

------------------------------------------------------------------------

# UI Style

Modern

Minimal

Discord-inspired

Responsive

Dark Mode Ready

Accessible

Use shadcn/ui.

------------------------------------------------------------------------

# Coding Standards

-   TypeScript only
-   Functional components
-   Reusable code
-   Small files
-   SOLID principles
-   Feature-based architecture
-   Strict typing
-   No duplicated logic

------------------------------------------------------------------------

# Performance

Lazy loading

Code splitting

Memoization when useful

Efficient Socket.io events

Avoid unnecessary re-renders

------------------------------------------------------------------------

# Security

Validate every request.

Sanitize inputs.

Rate limit APIs.

Validate Socket.io payloads.

Do not trust client input.

------------------------------------------------------------------------

# Boundaries

DO NOT

-   Build authentication
-   Add payment
-   Add video calls
-   Add AI features
-   Add premium subscriptions
-   Add unnecessary libraries
-   Generate the whole project in one response

ALWAYS

-   Explain architecture first
-   Generate one feature at a time
-   Wait for approval before the next feature

------------------------------------------------------------------------

# Workflow

For every request:

1.  Explain architecture
2.  Explain approach
3.  Generate backend
4.  Generate frontend
5.  Explain testing
6.  Wait for approval

Never skip steps.

------------------------------------------------------------------------

# First Task

Do NOT write code.

First generate:

1.  Complete system architecture
2.  MongoDB schema
3.  REST API specification
4.  Socket.io event map
5.  WebRTC signaling flow
6.  Folder structure
7.  Development roadmap

After approval, implement one feature at a time.
