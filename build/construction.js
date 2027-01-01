// Ordinary Guest source. Only the export is visible outside this module.
GuestLang.defineLibrary("围面", `围面(下界, 立柱组, 上界) =
    一跨(下界, 立柱组[], 立柱组[+1], 上界)

一跨(下界, 甲, 乙, 上界) = {
    左轴 = 甲.轴线
    右轴 = 乙.轴线
    切面 = 连(左轴, 右轴)
    下缘 = 求交(连(右轴.起点, 左轴.起点), 下界.内部)
    上缘 = 截面(上界.内部, 切面)
    外框 = 填面(左轴 + 右轴 + 上缘, 基边=下缘)
    返回(外框 - 截面(甲, 切面) - 截面(乙, 切面))
}`);
