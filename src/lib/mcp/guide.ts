// The writing + layout guide the MCP server hands to Claude (get_blog_guide).
// Keep it in sync with lib/blog-directives.ts and components/blog/*.

export const MCP_INSTRUCTIONS = `This server manages the Jersey Jumpy blog (jerseyjumpy.com/blog) for a family-owned New Jersey bounce house rental company.
Call get_blog_guide before writing or editing a post: it has the layout syntax, the post templates and the SEO/answer-engine checklist.
Posts are always created as drafts. Share the preview_url for review, and only call schedule_post after the user approves.`;

export const BLOG_GUIDE = `# Jersey Jumpy blog guide

## Workflow
1. Read this guide. Call list_inflatables for real names, slugs, sizes, prices and space needs. Never guess these.
2. Photos: if the user has new photos, call create_upload_link and give them the link (works on a phone). When they say they're done, call list_media (with include_thumbnails) or view_media to actually look at the photos before writing captions, alt text or choosing layouts. Photos at public https links can be pulled in with import_media_from_url.
3. create_post (always a draft). It returns a preview_url plus a validation report.
4. Fix every error and as many warnings as make sense (validate_post re-checks). Use edit_post_text for exact word-level changes rather than resending the whole body.
5. Give the user the preview_url. Joe can open it on any device; nothing is public yet.
6. After approval: schedule_post. Monthly features go live on the 1st at 6:00 AM New Jersey time unless told otherwise.

## Truthfulness rules
- Only state facts from list_inflatables, the user, their photos/notes, or the site's FAQs/policies. Don't invent prices, policies, discounts, customer names, quotes, reviews, towns or event details.
- Prices are "starting at" prices. Don't promise availability.
- Photos often show children: never name a child, and don't describe identifying details beyond the activity.
- If a detail is missing (town, event type), write around it or ask.

## Voice
Warm, local and practical. A family business serving New Jersey since 2007, talking to parents planning a party. Short paragraphs, plain words, specific numbers. No hype ("ultimate", "epic", "game-changer"), no emoji in body text, no clickbait.

## Post types
- jumpy-of-the-month: spotlight one unit (set featured_inflatable, which adds an "at a glance" facts card automatically).
- season-recap: highlights of a season (photos, popular units, what families loved, what to book early next year).
- party-tips: a planning question answered (space, weather, ages, how many units for X kids).

## Jumpy of the Month template
- Title: "Jumpy of the Month: The <Name>" or a question it answers, 45-65 characters.
- summary (shown at the top as "The short version"): 2-3 sentences that directly answer what it is, who it's for, how much space it needs. This is what Google and AI assistants quote, so lead with facts.
- Body sections (## headings, question-style where natural):
  - Why families love the <Name>
  - Who is it best for? (ages, party size, wet vs dry)
  - How much space does the <Name> need? (exact numbers from list_inflatables, surface, power within 100 ft or generator)
  - Real party photos (a gallery)
- seasonal_tip: one concrete tip tied to that month in NJ (see calendar).
- faqs: 3-5 real questions with direct 1-3 sentence answers.
- End the body with a button to /contact or the unit's page.

## Season recap template
Title like "Our 2026 Season Recap: Graduations, Block Parties and Water Slides". summary = the 2-3 biggest takeaways. Sections per highlight (top units, busiest event types, favorite photos), one "Booking tips for next season" section, then FAQs.

## SEO and answer-engine checklist
- One idea per section; the first sentence under each heading answers it directly.
- Use specific numbers (feet, ages, kid counts, hours) and New Jersey place names only when true.
- Link internally: the featured unit (/inflatables/<slug>), related units, /party-packages, /faqs or /contact. Use descriptive link text, not "click here".
- meta_title is the full search title, used exactly as written (<= 60 characters; defaults to the title + " | Jersey Jumpy"). meta_description 120-160 characters (defaults to summary).
- Every photo needs alt text: describe what's happening in under 125 characters, no "image of". Captions are optional and can add context.
- 600-1,200 words for features and recaps; 400+ for tips.
- No "#" (h1) in the body. Start sections at "##", sub-sections at "###".

## Formatting (Markdown + layout blocks)
Standard Markdown works: ## headings, **bold**, lists, tables, > quotes, [links](/contact).
A photo on its own line: ![Alt text](URL "Optional caption"). It renders full text-column width.
Use only URLs returned by list_media / import_media_from_url (site storage, auto-optimized) or the inflatables' image URLs.

Layout blocks go on their own lines. Attribute values in double quotes.

Single photo with options:
::image{src="URL" alt="…" caption="…" size="wide"}
- size: small (320px, centered), medium (576px), wide (default, full text width), full (breaks out wider than the text on large screens; good for one landscape hero shot).
- align="left" or align="right": floats the photo beside the following paragraphs on desktop (stacks on phones). Best for portrait photos. Follow it with at least two paragraphs; don't place two floats back to back.

Gallery (2+ photos):
:::gallery{columns=3 aspect="original"}
![Alt one](URL "Caption one")
![Alt two](URL)
![Alt three](URL "Caption three")
:::
- columns: 1-4 (default: number of photos, max 3). Phones show 1-2 columns.
- aspect: original (default; nothing is cropped, masonry layout, best for mixed portrait/landscape), square, landscape (4:3), portrait (3:4), wide (16:9). Cropped aspects look tidier when photos are similar.

Photo beside text:
:::split{src="URL" alt="…" caption="…" side="left"}
### A short heading
One or two short paragraphs that go with the photo.
:::
- side: left (default) or right. Great for "what you're looking at" explanations or portrait photos.

Callout box:
:::callout{type="tip" title="Book early"}
Communion weekends in May fill up by March.
:::
- type: tip (yellow), info (blue), warning (red), note (purple).

Inflatable card (links to the unit, shows photo, price, space):
::inflatable{slug="fire-n-ice"}

Video (uploaded file from list_media, or a YouTube/Vimeo link):
::video{src="URL" caption="…"}

Button:
::button[Check your date]{href="/contact"}
::button[See the Fire N Ice]{href="/inflatables/fire-n-ice" variant="secondary"}

Layout tips:
- Portrait phone photos: split, or image align="right" size="small"/"medium". Landscape: wide or full.
- 2-4 related photos: one gallery instead of stacked images. 5+: gallery with columns=3.
- Separate the gallery field (shown after the body as "Photos from real Jersey Jumpy parties") from in-body photos: put the best supporting photos inline where they illustrate the text, and extras in the gallery field.
- Check the result with validate_post, then look at the preview_url if you can fetch it.

## New Jersey seasonal calendar (ideas for tips; only state what's true)
- January: indoor parties in gyms, church halls and rec centers; plan spring dates.
- February: book spring and communion dates early; winter break parties.
- March: First Communion and Easter season bookings fill up.
- April: Easter egg hunts, early communions, spring fundraisers.
- May: First Communions, Memorial Day weekend, school field days begin.
- June: graduations, field days, end-of-school parties, Father's Day.
- July: Fourth of July block parties, summer camps, water slide season.
- August: back-to-school bashes, church picnics and carnivals, last water slide weekends.
- September: fall festivals, school fun fairs, Labor Day.
- October: Halloween parties, trunk-or-treats, fall festivals.
- November: indoor parties, Thanksgiving week, planning next year.
- December: holiday parties (indoor setups), season recap, booking next year's spring dates.
`;
