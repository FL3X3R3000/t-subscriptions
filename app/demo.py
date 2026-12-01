import argparse
import json
from uuid import UUID

from app.db import SessionLocal
from app.main import issue_token
from app.state import lock_user, touch


def main() -> None:
    parser = argparse.ArgumentParser(
        description="Выпустить демо-токен для уже существующего локального пользователя."
    )
    parser.add_argument("user_id", type=UUID)
    args = parser.parse_args()
    with SessionLocal.begin() as session:
        lock_user(session, args.user_id)
        touch(session, args.user_id)
        credentials = issue_token(session, args.user_id)
    print(json.dumps(credentials.model_dump(mode="json"), ensure_ascii=False))


if __name__ == "__main__":
    main()
