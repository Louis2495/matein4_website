import { test, expect } from "@playwright/test";

test("profile picture can be zoomed and dragged before applying a square crop", async ({page, isMobile}) => {
  await page.goto("/#profile");
  const upload = page.getByLabel("Upload profile picture", {exact:true});
  const data = await page.evaluate(() => {
    const canvas = document.createElement("canvas");
    canvas.width = 800;
    canvas.height = 400;
    const ctx = canvas.getContext("2d")!;
    ctx.fillStyle = "red";
    ctx.fillRect(0,0,300,400);
    ctx.fillStyle = "blue";
    ctx.fillRect(300,0,500,400);
    return canvas.toDataURL().split(",")[1];
  });
  const photo = {name:"test.png", mimeType:"image/png", buffer:Buffer.from(data,"base64")};
  await upload.setInputFiles(photo);
  const dialog = page.getByRole("dialog", {name:"Adjust profile picture"});
  const preview = dialog.locator("canvas");
  await expect(preview).toBeVisible();
  const zoom = dialog.getByRole("slider", {name:"Zoom"});
  await dialog.getByRole("button",{name:"Zoom out"}).click();
  expect(Number(await zoom.inputValue())).toBeLessThan(1);
  await dialog.getByRole("button",{name:"Reset crop"}).click();
  await expect(zoom).toHaveValue("1");
  const rect = (await preview.boundingBox())!;
  const x = Math.round(rect.x + rect.width / 2), y = Math.round(rect.y + rect.height / 2);
  if (isMobile) {
    const client = await page.context().newCDPSession(page);
    const touch = (type:"touchStart"|"touchMove"|"touchEnd", ...xs:number[]) =>
      client.send("Input.dispatchTouchEvent",{type,touchPoints:xs.map((x,id)=>({x,y,id}))});
    await touch("touchStart",x-25,x+25);
    await touch("touchMove",x-38,x+38);
    await touch("touchEnd");
    await expect.poll(async () => Number(await zoom.inputValue())).toBeGreaterThan(1);
    await touch("touchStart",x-85);
    await touch("touchMove",x+85);
    await touch("touchEnd");
  } else {
    await dialog.getByRole("button",{name:"Zoom in"}).click();
    await page.mouse.move(x-100,y);
    await page.mouse.down();
    await page.mouse.move(x+100,y,{steps:5});
    await page.mouse.up();
  }
  await expect.poll(() => preview.evaluate(c => c.getContext("2d")!.getImageData(320,320,1,1).data[0])).toBe(255);
  await dialog.getByRole("button",{name:"Apply"}).click();
  const avatar = page.getByAltText("Your profile picture");
  await expect(avatar).toBeVisible();
  const saved = await avatar.getAttribute("src");
  expect(await avatar.evaluate(async (el:HTMLImageElement) => {
    await el.decode();
    const ctx = document.createElement("canvas").getContext("2d")!;
    ctx.drawImage(el,0,0);
    return [el.naturalWidth,el.naturalHeight,ctx.getImageData(128,128,1,1).data[0] > 240];
  })).toEqual([256,256,true]);
  await upload.setInputFiles(photo);
  await dialog.getByRole("button",{name:"Cancel"}).click();
  await expect(avatar).toHaveAttribute("src",saved!);
});
