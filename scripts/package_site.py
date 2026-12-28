#!/usr/bin/env python3
"""Stage a validated, allowlisted public reader without copying research inputs."""
import json
from pathlib import Path
import re
import shutil
from tempfile import TemporaryDirectory

if __name__ == '__main__' and not __package__:
    import generate, research_checks
else:
    from scripts import generate, research_checks

ROOT=Path(__file__).resolve().parents[1]
OUT=ROOT/'_site'
ROUTES={'map','data','briefs','institutions','methodology','markets','compare','coverage','updates',
        'activity','care','sources','transactions','explore'}
PUBLIC_DATA={'access.json','briefs.json','coverage.json','evidence.json','institutions.json',
             'market-research.json','member-directory.json','relationships.json','release.json',
             'tier2-institutions.json','tracker.csv','tracker.json','tracker.md'}
ASSET_TYPES={'.geojson','.css','.js','.mjs','.svg','.png','.jpg','.webp','.ico','.woff2','.woff','.ttf'}
NON_PUBLIC=re.compile(r'(^|[/_.-])(private|drafts?|internal|secrets?|notes?|candidates?|leads?|scratch|backup|raw)([/_.-]|$)',re.I)

def public_paths(root):
    for name in ['index.html', 'METHODOLOGY.md']:
        yield root/name
    for name in sorted(ROUTES | {'assets'}):
        base = root/name
        if not base.is_dir() or base.is_symlink():
            continue
        for path in base.rglob('*'):
            if path.is_symlink() or not path.is_file():
                continue
            rel = path.relative_to(base)
            if any(part.startswith('.') for part in rel.parts):
                continue
            generate.check_public_text(rel.as_posix(), 'public filename')
            if NON_PUBLIC.search(rel.as_posix()):
                continue
            if name == 'assets':
                if (path.suffix in ASSET_TYPES or rel.as_posix() in {'places.json','MAP-SOURCES.md'}
                        or re.fullmatch(r'(?:fonts|icons|vendor)/(?:[\w.-]+-)?LICENSE\.txt', rel.as_posix())):
                    yield path
            elif name == 'data':
                if rel.as_posix() in PUBLIC_DATA | {'index.html'}:
                    yield path
            elif path.name == 'index.html':
                yield path
            elif name == 'briefs' and re.fullmatch(r'INDEX\.md|\d{4}-\d{2}-\d{2}\.(?:md|json)',rel.as_posix()):
                yield path
            elif name == 'institutions' and len(rel.parts) == 1 and path.suffix == '.md':
                yield path

def validate_package(stage):
    """Verify the actual bytes to deploy, independently of any earlier CI step."""
    release = generate.read_json(stage/'data/release.json', {})
    projections, _ = generate.build(stage, release.get('as_of', '2026-10-20'))
    for path, expected in projections.items():
        if path.name == 'SEED-REPORT.md':
            continue  # engineering documentation is not published
        if not path.is_file() or path.read_text(encoding='utf-8') != expected:
            raise generate.DataError(f'Stale or missing projection: {path.relative_to(stage)}')
    tracker = json.loads(projections[stage/'data/tracker.json'])
    if (stage/'assets/desk.mjs').exists():
        research_checks.validate(stage, tracker, generate)
    approved = generate.approved_social_links(tracker['records'])
    for path in stage.rglob('*'):
        if not path.is_file():
            continue
        label = path.relative_to(stage).as_posix()
        if path.parent == stage/'institutions' and path.suffix == '.md' and path not in projections:
            raise generate.DataError('Unregistered profile in public package')
        if path.parent == stage/'briefs' and path.suffix == '.json' and not path.with_suffix('.md').exists():
            raise generate.DataError('Unpaired edition metadata in public package')
        if path.suffix in {'.json','.geojson'}:
            value = generate.checked_json(path.read_text(encoding='utf-8'), label)
            content = json.dumps(value, ensure_ascii=False)
        else:
            # Also catch text accidentally saved with an image or font extension.
            content = path.read_bytes().decode('utf-8', errors='replace')
        # Only reviewed tracker entries and their derived publications may
        # carry a company/post pair. Other feeds never inherit their approval.
        reviewed = (path in projections or label in {'data/tracker.csv','data/evidence.json'}
                    or path.parent == stage/'briefs')
        if not reviewed and path.suffix in {'.json', '.geojson'} and re.search(
                r'(?i)linkedin[-_ ]*review|official[-_ ]*linkedin', content):
            raise generate.DataError(f'{label}: LinkedIn reviews belong in the canonical tracker')
        generate.check_public_text(content, label, approved if reviewed else ())

def package(root=ROOT):
    out=root/'_site'
    if not (root/'index.html').is_file() or (root/'index.html').is_symlink():
        raise SystemExit('Cannot stage: reader index.html is missing')
    with TemporaryDirectory(dir=root, prefix='.ihb-stage-') as directory:
        stage=Path(directory)
        for source in public_paths(root):
            if source.is_file() and not source.is_symlink():
                target = stage/source.relative_to(root)
                target.parent.mkdir(parents=True,exist_ok=True)
                shutil.copy2(source,target)
        (stage/'.nojekyll').touch()
        validate_package(stage)
        if out.exists():
            shutil.rmtree(out)
        stage.rename(out)
    return out

if __name__=='__main__':
    try:
        print(package())
    except (generate.DataError, FileNotFoundError, json.JSONDecodeError) as error:
        raise SystemExit(f'Cannot stage: {error}') from error
