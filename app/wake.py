from time import sleep

from redis import Redis, RedisError

from app.config import settings

KEY = "t-subscriptions:worker-wake"
client = (
    Redis.from_url(settings.redis_url, socket_connect_timeout=0.25, socket_timeout=3)
    if settings.redis_url
    else None
)


def notify_worker() -> None:
    if client is None:
        return
    try:
        with client.pipeline() as pipeline:
            pipeline.rpush(KEY, "1").ltrim(KEY, -4, -1).execute()
    except RedisError:
        return


def wait_for_work() -> None:
    interval = settings.worker_poll_seconds
    if client is not None:
        try:
            client.blpop([KEY], timeout=min(max(interval, 1), 2))
            return
        except RedisError:
            pass
    sleep(interval)
