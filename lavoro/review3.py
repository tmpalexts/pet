from playwright.sync_api import sync_playwright
from PIL import Image,ImageDraw
import io
with sync_playwright() as p:
 b=p.chromium.launch(args=['--no-sandbox','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']);pg=b.new_page(viewport={'width':1100,'height':800},device_scale_factor=1);pg.goto('http://127.0.0.1:4174/',wait_until='domcontentloaded');pg.wait_for_function('window.__reviewFrame !== undefined',timeout=30000);pg.evaluate('window.__freezeReview=true');pg.wait_for_timeout(1500)
 out=Image.new('RGB',(660,3*200),'white');draw=ImageDraw.Draw(out)
 for i in range(3):
  for j,t in enumerate([0,0.5,1.0]):
   pg.evaluate('([i,t]) => window.__reviewFrame(i,t)',[i,t]);im=Image.open(io.BytesIO(pg.screenshot(timeout=30000))).convert('RGB');im=im.crop((560,300,1045,715));im.thumbnail((220,172));out.paste(im,(j*220,i*200));draw.text((j*220+5,i*200+175),f'clip {i} at {t}s',fill='black')
  print('reviewed',i,flush=True)
 out.save('pet_studio/work/prime3.jpg');b.close()
