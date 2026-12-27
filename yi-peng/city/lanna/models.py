"""models.py: the names of the family and the function that draws each"""
import chedis, halls, small

MODELS = dict(VIHARN_L=halls.viharn_l, VIHARN_M=halls.viharn_m, UBOSOT=halls.ubosot, TEAK_HALL=halls.teak_hall, HO_TRAI=small.ho_trai, SALA=small.sala, KUTI_L=small.kuti_l, KUTI_S=small.kuti_s, BELL_TOWER=small.bell_tower,
              CHEDI_BELL=chedis.chedi_bell, CHEDI_GOLD=chedis.chedi_gold, CHEDI_NICHES=chedis.chedi_niches, CHEDI_BURMESE=chedis.chedi_burmese, CHEDI_RUIN=chedis.chedi_ruin, GATE_KHONG=small.gate_khong, WALL=small.wall)
