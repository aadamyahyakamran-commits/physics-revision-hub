# run in the PC VM: copies a map's latest bake into public/  (usage: bash tools/map_sync.sh reactor)
N="${1:-facility}"
cd "$HOME/mnt/Desktop/physics-revision-hub" && python3 -c "
from PIL import Image
Image.open('_to_delete/$N/${N}_lm.png').convert('RGB').save('public/tex/fac/${N}_lm.webp', quality=94, method=6)
" && cp "_to_delete/$N/${N}_lm.json" public/tex/fac/ && cp "_to_delete/$N/$N.glb" public/models/ && ls -la "public/tex/fac/${N}_lm.webp" "public/models/$N.glb"
