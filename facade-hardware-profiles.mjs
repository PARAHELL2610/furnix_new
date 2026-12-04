export const blum110 = {
  article: '71B3550',
  plate: '173H7100',
  memo: 'https://d2.blum.com/services/BEC003/mem008b-p_fl_dok_bsg_%24sen-sg_%24aof_%24v1.pdf#page=2',
  drawing: 'https://publications.blum.com/2026/catalogue/en/71/',
  plateDrawing: 'https://publications.blum.com/2024/catalogue/en/152/',
};

export const freeSpaceD = {
  article: '372.27.502',
  kronasArticle: '113980',
  drawing: 'https://www.hafele.com/INTERSHOP/static/WFS/Haefele-HAC-Site/-/Haefele/en_US/pim/documents/ins-doc-04656238.pdf#page=2',
};

export function isFreeSpaceD(choice) {
  return choice?.article === freeSpaceD.article ||
    (choice?.supplier === 'KRONAS' && choice.article === freeSpaceD.kronasArticle);
}

export function detailedHinge(door, cabinet, y, installation) {
  const {center: [x, , z], size: [width, , thickness], hingeSide} = door;
  const side = hingeSide === 'right' ? 1 : -1;
  const innerSide = side * (cabinet.width / 2 - cabinet.thickness);
  const overlay = side * (x + side * width / 2 - innerSide);
  // Straight 110° hinge and zero-height-spacing plate: FA = TB + 11.
  const boringDistance = overlay - 11;
  if (boringDistance < 3 || boringDistance > 7 || thickness < 16 || thickness > 26) return null;
  const cupX = installation?.cup[0] ?? x + side * (width / 2 - boringDistance - 17.5);
  const innerFace = installation?.cup[2] ?? z - thickness / 2;
  const plateX = (installation?.plate[0] ?? innerSide) - side * 4.25;
  const plateZ = installation?.plate[2] ?? cabinet.depth / 2 - 37;
  const plateY = installation?.plate[1] ?? y;
  const armX = (plateX + cupX) / 2;
  const armDepth = Math.abs(innerFace - plateZ);
  return [
    {center: [cupX, y, innerFace + 6.5], size: [35, 35, 13], shape: 'cup'},
    {center: [cupX, y, innerFace - 1.5], size: [42, 48, 3]},
    {center: [armX, y, (innerFace + plateZ) / 2], size: [Math.max(14, Math.abs(plateX - cupX)), 12, armDepth + 8]},
    {center: [plateX, plateY, plateZ], size: [8.5, 38, 17]},
    {center: [plateX, plateY, plateZ], size: [5, 17, 40]},
  ];
}

export function detailedFreeSpace(cabinet) {
  if (cabinet.width > 1800 || cabinet.depth < 63 || cabinet.height < 173 + cabinet.thickness) return [];
  return [-1, 1].map(side => {
    const x = side * (cabinet.width / 2 - cabinet.thickness - 8);
    const top = cabinet.height - cabinet.thickness;
    const front = cabinet.depth / 2;
    return [
      {center: [x, top - 86.5, front - 31.5], size: [16, 173, 63]},
      {center: [x, top - 44, front - 13], size: [13, 75, 12]},
      {center: [x, top - 55, front + 1], size: [12, 38, 4]},
    ];
  });
}
