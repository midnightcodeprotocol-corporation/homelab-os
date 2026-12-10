"""Small, bounded Hacker News feed client with a fixed trusted upstream."""
import httpx

from app.security.url_policy import validate_url

_TOP_STORIES = "https://hacker-news.firebaseio.com/v0/topstories.json"


async def fetch_tech_news(limit: int = 5) -> list[dict[str, int | str]]:
    """Return a small list of public HN stories; no user-provided feed URLs are fetched."""
    limit = max(1, min(limit, 10))
    validate_url(_TOP_STORIES, "EXTERNAL_MEDIA_FEED")
    timeout = httpx.Timeout(4.0)
    async with httpx.AsyncClient(timeout=timeout, follow_redirects=False) as client:
        response = await client.get(_TOP_STORIES)
        response.raise_for_status()
        story_ids = response.json()
        if not isinstance(story_ids, list):
            return []
        output = []
        for story_id in story_ids[:limit]:
            if not isinstance(story_id, int) or story_id < 1:
                continue
            story_url = f"https://hacker-news.firebaseio.com/v0/item/{story_id}.json"
            item_response = await client.get(story_url)
            item_response.raise_for_status()
            item = item_response.json()
            if not isinstance(item, dict) or not item.get("title"):
                continue
            link = item.get("url") or f"https://news.ycombinator.com/item?id={story_id}"
            output.append({"id": story_id, "title": str(item["title"])[:300], "url": str(link)[:2048], "points": int(item.get("score") or 0)})
        return output
