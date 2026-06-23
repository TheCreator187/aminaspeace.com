from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    app_name: str = "Amina Lead Finder"
    debug: bool = False
    database_url: str = "postgresql+asyncpg://leads:leads@localhost:5432/leads_crm"
    api_prefix: str = "/api/v1"
    cors_origins: str = "http://localhost:5173,http://127.0.0.1:5173"

    amina_auth_user: str = "admin55826"
    amina_auth_password_hash: str = ""
    amina_auth_password: str = ""
    # JSON map of username → bcrypt hash, e.g. {"user":"$2b$12$..."}
    amina_team_users_json: str = ""
    amina_session_secret: str = "change-me-in-production"
    amina_session_hours: int = 8
    session_idle_minutes: int = 30

    production_hardening: bool = True
    disable_api_docs: bool = True
    trusted_hosts: str = "aminaspeace.com,www.aminaspeace.com,localhost,127.0.0.1"
    login_max_attempts_per_ip: int = 8
    login_max_attempts_per_user: int = 12
    login_lockout_minutes: int = 15
    public_rate_limit_per_minute: int = 15
    api_rate_limit_per_minute: int = 180
    max_request_body_bytes: int = 1_048_576
    require_bcrypt_auth: bool = True

    scraper_user_agent: str = (
        "AminaLeadBot/2.0 (+https://aminaspeace.com; purecapital.us)"
    )
    scraper_max_concurrent: int = 6
    scraper_requests_per_second: float = 1.2
    scraper_respect_robots: bool = True
    scraper_domain_crawl_max_pages: int = 10
    scraper_max_subpages: int = 14
    scraper_statewide_cities: int = 999
    scraper_per_city_limit: int = 100
    scraper_registry_max_results: int = 50
    scraper_max_pages_per_job: int = 2000
    scraper_city_delay_seconds: float = 1.5
    pure_finance_submissions_dir: str = "/data/pure-finance-submissions"
    pure_finance_prequal_inbox_dir: str = "/data/pure-finance-submissions/prequalification"
    purecapital_site_url: str = "https://purecapital.us"
    team_avatars_dir: str = "data/avatars"
    team_messages_dir: str = "data/messages"
    team_message_max_attachment_bytes: int = 10 * 1024 * 1024

    # Twilio Programmable Voice (PSTN in/out). Leave blank to disable.
    twilio_account_sid: str = ""
    twilio_auth_token: str = ""
    twilio_api_key_sid: str = ""
    twilio_api_key_secret: str = ""
    twilio_twiml_app_sid: str = ""
    twilio_phone_number: str = ""
    twilio_inbound_users: str = ""
    voip_webhook_base_url: str = "https://aminaspeace.com/api/v1"

    # Self-hosted OpenACH (admin-only via /openach/ + signed cookie)
    openach_enabled: bool = False
    openach_internal_url: str = "http://127.0.0.1:8082"
    openach_admin_login: str = ""
    openach_admin_password: str = ""

    @property
    def cors_origin_list(self) -> list[str]:
        return [o.strip() for o in self.cors_origins.split(",") if o.strip()]

    @property
    def trusted_host_list(self) -> list[str]:
        return [h.strip() for h in self.trusted_hosts.split(",") if h.strip()]

    @property
    def twilio_voice_enabled(self) -> bool:
        return bool(
            self.twilio_account_sid
            and self.twilio_auth_token
            and self.twilio_api_key_sid
            and self.twilio_api_key_secret
            and self.twilio_twiml_app_sid
            and self.twilio_phone_number
        )

    @property
    def twilio_inbound_user_list(self) -> list[str]:
        if not self.twilio_inbound_users.strip():
            return []
        return [u.strip() for u in self.twilio_inbound_users.split(",") if u.strip()]


settings = Settings()


def validate_security_config() -> None:
    if not settings.production_hardening:
        return
    weak_secrets = {"", "change-me-in-production", "changeme", "secret"}
    if settings.amina_session_secret.strip().lower() in weak_secrets:
        raise RuntimeError(
            "Set AMINA_SESSION_SECRET to a long random value (32+ chars) in .env"
        )
    if len(settings.amina_session_secret) < 32:
        raise RuntimeError("AMINA_SESSION_SECRET must be at least 32 characters")
    from app.core.team_users import bundled_seed_users

    if settings.require_bcrypt_auth and not bundled_seed_users():
        raise RuntimeError(
            "No team users configured — set AMINA_TEAM_USERS_JSON or AMINA_AUTH_PASSWORD_HASH in .env"
        )
    if settings.amina_auth_password and settings.require_bcrypt_auth:
        raise RuntimeError(
            "Remove AMINA_AUTH_PASSWORD from .env; use AMINA_AUTH_PASSWORD_HASH only"
        )
