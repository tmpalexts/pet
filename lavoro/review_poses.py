from playwright.sync_api import sync_playwright
from PIL import Image,ImageOps,ImageDraw
import io
with sync_playwright() as p:
 b=p.chromium.launch(args=['--no-sandbox','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']);pg=b.new_page(viewport={'width':1050,'height':850},device_scale_factor=1);pg.goto('http://127.0.0.1:4174/',wait_until='domcontentloaded');pg.wait_for_timeout(10000)
 options=pg.locator('#buddyMove option').all_text_contents();print('clips:',len(options),flush=True)
 ims=[]
 for i,name in enumerate(options):
  pg.select_option('#buddyMove',str(i));pg.wait_for_timeout(800);raw=pg.locator('#buddy').screenshot(timeout=30000);im=Image.open(io.BytesIO(raw)).convert('RGB'); im.thumbnail((300,200));ims.append((name,im));print(i,name,flush=True)
 grid=Image.new('RGB',(900,7*232),'white'); draw=ImageDraw.Draw(grid)
 for j,(name,im) in enumerate(ims):
  x=(j%3)*300;y=(j//3)*232;grid.paste(im,(x,y));draw.text((x+4,y+202),f'{j}: {name[:36]}',fill='black')
 grid.save('pet_studio/work/buddy_review.jpg',quality=85);b.close()
