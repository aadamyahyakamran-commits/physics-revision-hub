# run in the PC VM: copies the latest bake into public/
cd "$HOME/mnt/Desktop/physics-revision-hub" && python3 -c "
from PIL import Image
Image.open('_to_delete/facility/facility_lm.png').convert('RGB').save('public/tex/fac/facility_lm.webp', quality=94, method=6)
" && cp _to_delete/facility/facility_lm.json public/tex/fac/facility_lm.json && cp _to_delete/facility/facility.glb public/models/facility.glb && ls -la public/tex/fac/facility_lm.webp public/models/facility.glb
