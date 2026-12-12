require('./observer.cjs')
  .observer()()
  .then((list) => {
    console.log(JSON.stringify(list[0] || { message: '未找到本机 Codex 会话' }, null, 2));
  });
