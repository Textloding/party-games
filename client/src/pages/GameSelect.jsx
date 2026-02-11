import { motion } from 'framer-motion'
import { useNavigate } from 'react-router-dom'

function GameSelect() {
  const navigate = useNavigate()

  const games = [
    {
      id: 'squid-game',
      name: '一二三木头人',
      nameEn: 'Red Light Green Light',
      description: '经典鱿鱼游戏，木头人转身时停下，否则淘汰！',
      icon: '🦑',
      color: 'from-pink-600 to-red-600',
      borderColor: 'border-pink-500',
      players: '1-50人',
      path: '/squid-game',
      midJoin: true
    },
    {
      id: 'tug-of-war',
      name: '摇晃拔河',
      nameEn: 'Shake Tug of War',
      description: '两队对抗！疯狂摇晃手机为你的队伍加油！',
      icon: '💪',
      color: 'from-blue-600 to-cyan-600',
      borderColor: 'border-blue-500',
      players: '2-50人',
      path: '/tug-of-war',
      midJoin: false
    },
    {
      id: 'racing',
      name: '道具赛车',
      nameEn: 'Item Racing',
      description: '疯狂加速！使用道具攻击对手，争夺冠军！',
      icon: '🏎️',
      color: 'from-green-600 to-emerald-600',
      borderColor: 'border-green-500',
      players: '1-50人',
      path: '/racing',
      midJoin: false
    },
    {
      id: 'gold-miner',
      name: '黄金矿工',
      nameEn: 'Gold Miner Battle',
      description: '多人同屏挖矿竞技！抢夺流动大奖，购买道具称霸矿场！',
      icon: '⛏️',
      color: 'from-yellow-600 to-amber-600',
      borderColor: 'border-yellow-500',
      players: '1-50+人',
      path: '/gold-miner',
      midJoin: true
    },
    {
      id: 'tank-battle',
      name: '坦克大战',
      nameEn: 'Tank Battle',
      description: '50+人大混战！操控坦克射击敌人，无限复活，争夺最强坦克！',
      icon: '🎯',
      color: 'from-green-600 to-emerald-600',
      borderColor: 'border-green-500',
      players: '1-50+人',
      path: '/tank-battle',
      midJoin: true
    },
    {
      id: 'flip-card',
      name: '翻牌游戏',
      nameEn: 'Memory Match',
      description: '翻开卡片找到相同的两张，考验你的记忆力！',
      icon: '🃏',
      color: 'from-purple-600 to-pink-600',
      borderColor: 'border-purple-500',
      players: '单人',
      externalUrl: null // 翻牌游戏为外部链接，请在此配置你的翻牌游戏地址
    }
  ]

  return (
    <div className="min-h-screen bg-squid-dark relative overflow-hidden">
      {/* 全局毛玻璃背景层 */}
      <div className="fixed inset-0 backdrop-blur-sm bg-black/20 z-0" />
      {/* 背景装饰 */}
      <div className="absolute inset-0">
        <div className="absolute top-0 left-0 w-96 h-96 bg-squid-pink/10 rounded-full blur-3xl" />
        <div className="absolute bottom-0 right-0 w-96 h-96 bg-blue-500/10 rounded-full blur-3xl" />
        <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[600px] h-[600px] bg-purple-500/5 rounded-full blur-3xl" />
      </div>

      {/* 扫描线效果 */}
      <div className="absolute inset-0 scanlines opacity-20 pointer-events-none" />

      <div className="relative z-10 container mx-auto px-4 py-8">
        {/* 标题 */}
        <motion.div 
          className="text-center mb-12"
          initial={{ opacity: 0, y: -30 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6 }}
        >
          <div className="flex justify-center gap-6 mb-4">
            <motion.span 
              className="text-7xl font-bold"
              animate={{ 
                color: ['#ff6b9d', '#c084fc', '#60a5fa', '#34d399', '#fbbf24', '#ff6b9d']
              }}
              transition={{ duration: 4, repeat: Infinity, ease: 'linear' }}
            >
              ○
            </motion.span>
            <motion.span 
              className="text-7xl font-bold"
              animate={{ 
                color: ['#60a5fa', '#34d399', '#fbbf24', '#ff6b9d', '#c084fc', '#60a5fa']
              }}
              transition={{ duration: 4, repeat: Infinity, ease: 'linear' }}
            >
              △
            </motion.span>
            <motion.span 
              className="text-7xl font-bold"
              animate={{ 
                color: ['#34d399', '#fbbf24', '#ff6b9d', '#c084fc', '#60a5fa', '#34d399']
              }}
              transition={{ duration: 4, repeat: Infinity, ease: 'linear' }}
            >
              □
            </motion.span>
          </div>
          <h1 className="text-5xl md:text-6xl font-black text-white mb-4 tracking-wider">
            派对游戏
          </h1>
          <p className="text-white/60 text-lg">选择一个游戏开始</p>
        </motion.div>

        {/* 游戏卡片 - 上排3个，下排2个居中 */}
        <div className="max-w-6xl mx-auto">
          {/* 第一排：3个游戏 */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-6">
            {games.slice(0, 3).map((game, index) => (
              <motion.div
                key={game.id}
                className="relative group cursor-pointer"
                initial={{ opacity: 0, y: 30 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.2 + index * 0.1 }}
                onClick={() => game.externalUrl ? window.open(game.externalUrl, '_blank') : navigate(game.path)}
              >
                {/* 流动颜色边框 */}
                <div className="absolute -inset-[2px] rounded-2xl bg-gradient-to-r from-pink-500 via-purple-500 via-blue-500 via-cyan-500 to-pink-500 opacity-75 blur-sm group-hover:opacity-100 transition-opacity animate-gradient-flow" />
                <div className={`
                  relative overflow-hidden rounded-2xl border-2 ${game.borderColor}
                  bg-gradient-to-br ${game.color} p-1
                  transform transition-all duration-300
                  group-hover:scale-105 group-hover:shadow-2xl
                `}>
                  <div className="bg-squid-dark/80 backdrop-blur-md rounded-xl p-6 h-full flex flex-col">
                    <div className="text-6xl mb-3 transform group-hover:scale-110 transition-transform text-center">
                      {game.icon}
                    </div>
                    <h2 className="text-2xl font-black text-white mb-1 text-center">{game.name}</h2>
                    <p className="text-white/40 text-xs mb-3 font-mono text-center">{game.nameEn}</p>
                    <p className="text-white/70 text-sm mb-4 leading-relaxed text-center flex-1">{game.description}</p>
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <span className="text-white/50 text-sm">👥 {game.players}</span>
                        {game.midJoin && (
                          <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-green-500/20 text-green-400 border border-green-500/30">
                            可中途加入
                          </span>
                        )}
                      </div>
                      <span className={`px-3 py-1.5 rounded-full text-white font-bold text-sm bg-gradient-to-r ${game.color}`}>
                        开始 →
                      </span>
                    </div>
                  </div>
                </div>
              </motion.div>
            ))}
          </div>
          
          {/* 第二排：3个游戏 */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {games.slice(3).map((game, index) => (
              <motion.div
                key={game.id}
                className="relative group cursor-pointer"
                initial={{ opacity: 0, y: 30 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.5 + index * 0.1 }}
                onClick={() => game.externalUrl ? window.open(game.externalUrl, '_blank') : navigate(game.path)}
              >
                {/* 流动颜色边框 */}
                <div className="absolute -inset-[2px] rounded-2xl bg-gradient-to-r from-pink-500 via-purple-500 via-blue-500 via-cyan-500 to-pink-500 opacity-75 blur-sm group-hover:opacity-100 transition-opacity animate-gradient-flow" />
                <div className={`
                  relative overflow-hidden rounded-2xl border-2 ${game.borderColor}
                  bg-gradient-to-br ${game.color} p-1
                  transform transition-all duration-300
                  group-hover:scale-105 group-hover:shadow-2xl
                `}>
                  <div className="bg-squid-dark/80 backdrop-blur-md rounded-xl p-6 h-full flex flex-col">
                    <div className="text-6xl mb-3 transform group-hover:scale-110 transition-transform text-center">
                      {game.icon}
                    </div>
                    <h2 className="text-2xl font-black text-white mb-1 text-center">{game.name}</h2>
                    <p className="text-white/40 text-xs mb-3 font-mono text-center">{game.nameEn}</p>
                    <p className="text-white/70 text-sm mb-4 leading-relaxed text-center flex-1">{game.description}</p>
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <span className="text-white/50 text-sm">👥 {game.players}</span>
                        {game.midJoin && (
                          <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-green-500/20 text-green-400 border border-green-500/30">
                            可中途加入
                          </span>
                        )}
                      </div>
                      <span className={`px-3 py-1.5 rounded-full text-white font-bold text-sm bg-gradient-to-r ${game.color}`}>
                        开始 →
                      </span>
                    </div>
                  </div>
                </div>
              </motion.div>
            ))}
          </div>
        </div>

        {/* 底部提示 */}
        <motion.p 
          className="text-center text-white/30 text-sm mt-12"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ delay: 0.8 }}
        >
          更多游戏即将推出...
        </motion.p>
      </div>
    </div>
  )
}

export default GameSelect
