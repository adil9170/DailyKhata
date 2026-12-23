"""The solid words -> v.bin (city: metres; counter: 10 cm).   python export_words.py"""
import sys
from words import *
from webio import *
CITY = [('vadala', 'वडाळा', 60, 16., 1.1)]                                       # name, text, em, depth, bevel
SET = []
if __name__ == '__main__':
    p = Pack(); H = {}
    for name, text, em, depth, bevel in CITY + SET:
        w = word(text, em, depth, bevel); p.mesh(name, 'mesh', w['V'], w['F'], normal=(np.c_[w['N'], np.ones(len(w['V']))], 'nrm')); H[name] = [round(float(x), 3) for x in (w['adv'], *w['V'].min(0), *w['V'].max(0))]; print(name, text, len(w['V']), len(w['F']), H[name])
    p.write('v.bin', words=H)
