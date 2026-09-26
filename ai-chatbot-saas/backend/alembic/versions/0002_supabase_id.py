"""Add users.supabase_id for Supabase Auth.

Revision ID: 0002_supabase_id
Revises: 0001_initial
"""

import sqlalchemy as sa
from alembic import op

revision = "0002_supabase_id"
down_revision = "0001_initial"
branch_labels = None
depends_on = None


def upgrade() -> None:
    bind = op.get_bind()
    columns = {column["name"] for column in sa.inspect(bind).get_columns("users")}
    if "supabase_id" not in columns:
        op.add_column("users", sa.Column("supabase_id", sa.String(length=64), nullable=True))
        op.create_index("users_supabase_id_idx", "users", ["supabase_id"], unique=True)


def downgrade() -> None:
    op.drop_index("users_supabase_id_idx", table_name="users")
    op.drop_column("users", "supabase_id")
