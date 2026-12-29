from ocr.exits import StartupScan

scan = StartupScan()
assert not scan.due(None, 0, True)
assert not scan.due("raid", 1, False)
assert scan.due("raid", 1.5, True)
assert not scan.due("raid", 2, True)
assert scan.due("raid", 4, True)
assert not scan.due("raid", 90, True)
assert scan.due("next", 90, True)
print('Extraction schedule OK')
