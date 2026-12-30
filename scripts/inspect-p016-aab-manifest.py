"""Read version metadata from the AAB's protobuf Android manifest."""
from pathlib import Path
from zipfile import ZipFile

def varint(data, pos):
    value = shift = 0
    while pos < len(data) and shift < 70:
        byte = data[pos]
        pos += 1
        value |= (byte & 127) << shift
        if byte < 128:
            return value, pos
        shift += 7
    raise ValueError('Invalid protobuf')

def fields(data):
    pos = 0
    while pos < len(data):
        tag, pos = varint(data, pos)
        wire = tag & 7
        if wire == 0:
            value, pos = varint(data, pos)
        elif wire == 2:
            size, pos = varint(data, pos)
            value, pos = data[pos:pos + size], pos + size
        elif wire in (1, 5):
            size = 8 if wire == 1 else 4
            value, pos = data[pos:pos + size], pos + size
        else:
            raise ValueError('Unsupported protobuf wire type')
        yield tag >> 3, value

path = Path('tools/play-release/out/Parola-v0.7.22-vc40-SIGNED.aab')
with ZipFile(path) as bundle:
    root = dict(fields(bundle.read('base/manifest/AndroidManifest.xml')))[1]
    element = list(fields(root))
    name = next(v.decode() for k, v in element if k == 3)
    if name != 'manifest':
        raise ValueError('Unexpected root')
    attributes = {}
    for key, value in element:
        if key == 4:
            attr = dict(fields(value))
            if 2 in attr and 3 in attr:
                attributes[attr[2].decode()] = attr[3].decode()
    result = {key: attributes.get(key) for key in ('package', 'versionCode', 'versionName')}
    print(result)
    assert result == {'package': 'com.shadowlessstudios.passwordmanager', 'versionCode': '40', 'versionName': '0.7.22'}
