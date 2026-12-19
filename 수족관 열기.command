#!/bin/zsh
emulate -L zsh
readonly project="${0:A:h}"
readonly mac_copy="$HOME/Applications/Aquaria"
# Finder can grant access to individual files without allowing getcwd or
# realpath on the enclosing cloud folder. Keep Node entirely on local paths.
cd -q -- / || exit 1
export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"
readonly launch_mode="${1:-}"
aquaria_file_fallback() {
  print -u2 -- "$1"
  local page
  if [[ "$launch_mode" != --no-open ]]; then
    for page in "$project/Aquaria.html" "$project/output/Aquaria.html" "$mac_copy/Aquaria.html"; do
      if [[ -f "$page" ]] && /usr/bin/open "$page"; then
        print -- "브라우저에서 Aquaria.html을 열었습니다. 서버와 설정이 따로 저장됩니다."
        exit 0
      fi
    done
  fi
  print -u2 -- "Finder에서 Aquaria.html을 직접 열거나 실행본 ZIP을 이 Mac에 풀어 주세요."
  exit 1
}
if ! command -v node >/dev/null; then
  aquaria_file_fallback "수족관 서버를 시작하려면 Node.js가 필요합니다."
fi

umask 077
run_dir=$(/usr/bin/mktemp -d "${TMPDIR:-/tmp}/Aquaria.XXXXXXXX") ||
  aquaria_file_fallback "Mac에 수족관 임시 폴더를 만들 수 없습니다."
readonly run_dir
trap '/bin/rm -rf -- "$run_dir"' EXIT
trap 'exit 130' INT
trap 'exit 143' TERM
trap 'exit 129' HUP

aquaria_stage() {
  local src="$1" dest="$2"
  [[ -f "$src/dist/index.html" ]] &&
    /bin/mkdir -p "$dest/tools" &&
    /bin/cp "$src/tools/open.mjs" "$dest/tools/" &&
    /bin/cp -R "$src/dist" "$dest/"
}

# A file provider can make just the clicked command accessible. In that
# case use a separate, complete local release, never a partially copied one.
runtime="$run_dir/project"
if ! aquaria_stage "$project" "$runtime" 2>/dev/null; then
  runtime="$run_dir/local"
  if [[ "$project" == "$HOME/Library/CloudStorage/"* ]] &&
     aquaria_stage "$mac_copy" "$runtime" 2>/dev/null; then
    print -- "클라우드 폴더를 읽을 수 없어 이 Mac의 응용 프로그램 폴더에 있는 수족관을 실행합니다."
  else
    aquaria_file_fallback "서버에 필요한 수족관 파일을 복사할 수 없습니다."
  fi
fi

# Keep this shell alive so its EXIT trap also runs when the server stops.
node "$runtime/tools/open.mjs" "$@"
