#!/usr/bin/env bash

abort() {
  printf '%s\n' "$1" >&2
  exit 1
}

production_project() {
  local env_file="$1"
  local project="$2"
  local repo

  [[ "$project" =~ ^[a-z0-9][a-z0-9_-]*$ && "$project" != skyreserve ]] ||
    abort 'Choose an explicit production project distinct from the development project.'
  [[ -f "$env_file" && -r "$env_file" ]] || abort 'The production environment file is not readable.'
  repo="$(cd -- "$postgres_scripts/../../.." && pwd -P)"
  compose=(docker compose --env-file "$env_file" --project-name "$project" --file "$repo/docker-compose.production.yml")

  local container config_files
  container="$("${compose[@]}" ps --quiet db)" || abort 'Could not locate the production database service.'
  [[ -n "$container" ]] || abort 'Start the production database service first.'
  config_files="$(docker inspect --format '{{index .Config.Labels "com.docker.compose.project.config_files"}}' "$container")"
  [[ ",$config_files," == *,"$repo/docker-compose.production.yml",* ]] ||
    abort 'The database container is not part of the production Compose file.'
}
