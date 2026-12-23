"""bake/day.json -> ../src/stage/light.json: the light on open counter through the day"""
import json
J = json.load(open('bake/day.json')); p = '../src/stage/light.json'
json.dump(dict(hours=J['hours'], base=[[round(v, 4) for v in row] for row in J['base']]), open(p, 'w'), separators=(',', ':'))
