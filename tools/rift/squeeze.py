"""Gzip the packed map files (run after any bake). The game unpacks them itself; files already squeezed are left alone."""
import gzip, os
D = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../public/rift')
for n in ('terrace', 'island', 'island_t', 'miami', 'miami_t', 'datacenter', 'terminal'):
    f = f'{D}/{n}.bin'
    if not os.path.exists(f): continue
    b = open(f, 'rb').read()
    if b[:2] == b'\x1f\x8b': continue
    z = gzip.compress(b, 9, mtime=0); open(f, 'wb').write(z); print(n, len(b) // 1024, '->', len(z) // 1024, 'KB')
